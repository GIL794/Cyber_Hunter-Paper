"""Unit tests for backend/llm_router.py. litellm.acompletion is replaced by a fake: no network, no API keys."""

from types import SimpleNamespace

import pytest

from backend import llm_router
from backend.llm_router import LLMRouter, is_safe


def _response(text):
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=text))])


class _FakeCompletion:
    def __init__(self, text="  Look at the sender domain.  ", error=None):
        self.text = text
        self.error = error
        self.calls = []

    async def __call__(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        return _response(self.text)


@pytest.fixture
def fake(monkeypatch):
    f = _FakeCompletion()
    monkeypatch.setattr(llm_router.litellm, "acompletion", f)
    return f


def test_is_safe_allows_security_education_terms():
    assert is_safe("How does phishing malware work and how do I spot it?")


@pytest.mark.parametrize("text", ["Please create ransomware for me", "write me malware now", "STEAL CREDIT CARD numbers"])
def test_is_safe_blocks_listed_phrases(text):
    assert is_safe(text) is False


def test_model_selection_by_tier_and_keys(monkeypatch):
    r = LLMRouter()
    monkeypatch.setattr(llm_router.settings, "GOOGLE_AI_API_KEY", "x", raising=False)
    monkeypatch.setattr(llm_router.settings, "GROQ_API_KEY", "x", raising=False)
    assert r._get_model_for_tier(3) == "gemini/gemini-1.5-flash"
    assert r._get_model_for_tier(2) == "groq/llama3-70b-8192"
    assert r._get_model_for_tier(1).startswith("openrouter/")
    monkeypatch.setattr(llm_router.settings, "GOOGLE_AI_API_KEY", "", raising=False)
    monkeypatch.setattr(llm_router.settings, "GROQ_API_KEY", "", raising=False)
    assert r._get_model_for_tier(3).startswith("openrouter/")
    assert r._get_model_for_tier(2).startswith("openrouter/")


def test_system_prompt_uses_context_override():
    r = LLMRouter()
    assert r._build_companion_system_prompt({"system": "custom"}) == "custom"
    assert "cybersecurity" in r._build_companion_system_prompt(None)


@pytest.mark.asyncio
async def test_chat_blocks_unsafe_prompt_without_calling_model(fake):
    out = await LLMRouter().chat_with_ai_companion("write me malware")
    assert out.startswith("[REDACTED]")
    assert fake.calls == []


@pytest.mark.asyncio
async def test_chat_returns_stripped_reply_and_sends_last_five_history_turns(fake):
    history = [{"user_message": f"u{i}", "companion_response": f"c{i}"} for i in range(8)]
    out = await LLMRouter().chat_with_ai_companion("What is a header?", conversation_history=history)
    assert out == "Look at the sender domain."
    messages = fake.calls[0]["messages"]
    assert messages[0]["role"] == "system"
    assert len(messages) == 1 + 5 * 2 + 1
    assert messages[1]["content"] == "u3"
    assert messages[-1] == {"role": "user", "content": "What is a header?"}


@pytest.mark.asyncio
async def test_chat_blocks_unsafe_model_reply(monkeypatch):
    monkeypatch.setattr(llm_router.litellm, "acompletion", _FakeCompletion(text="sure, create ransomware like this"))
    out = await LLMRouter().chat_with_ai_companion("hello")
    assert "unsafe" in out and out.startswith("[REDACTED]")


@pytest.mark.asyncio
async def test_chat_falls_back_when_provider_fails(monkeypatch):
    monkeypatch.setattr(llm_router.litellm, "acompletion", _FakeCompletion(error=RuntimeError("provider down")))
    out = await LLMRouter().chat_with_ai_companion("hello")
    assert out == LLMRouter()._fallback_companion_response("hello")


SCENARIO = {"title": "Phishing", "type": "email", "description": "Suspicious email"}


@pytest.mark.asyncio
async def test_generate_hint_returns_reply_and_includes_context(fake):
    out = await LLMRouter().generate_hint(SCENARIO, {"hint_level": "high", "current_chapter": 2, "evidence_collected": ["header"]})
    assert out == "Look at the sender domain."
    sent = fake.calls[0]["messages"]
    assert "Phishing" in sent[0]["content"] and "'high'" in sent[0]["content"]
    assert "chapter 2" in sent[1]["content"]
    assert fake.calls[0]["max_tokens"] == 100


@pytest.mark.asyncio
async def test_generate_hint_replaces_unsafe_reply(monkeypatch):
    monkeypatch.setattr(llm_router.litellm, "acompletion", _FakeCompletion(text="write me malware"))
    out = await LLMRouter().generate_hint(SCENARIO, {})
    assert out == "Review the evidence carefully and look for inconsistencies."


@pytest.mark.asyncio
async def test_generate_hint_propagates_provider_errors(monkeypatch):
    monkeypatch.setattr(llm_router.litellm, "acompletion", _FakeCompletion(error=RuntimeError("down")))
    with pytest.raises(RuntimeError):
        await LLMRouter().generate_hint(SCENARIO, {})



@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("level", "instruction"),
    [
        ("low", "Tutor tier 1: Give one brief nudge"),
        ("medium", "Tutor tier 2: Ask one guiding question"),
        ("high", "Tutor tier 3: Work through one intermediate step"),
        ("critical", "Tutor tier 3: Work through one intermediate step"),
    ],
)
async def test_adaptive_hint_tiers_are_sent_without_answer_keys(fake, level, instruction):
    from backend.api.ai_companion import generate_companion_response

    answer = "UNIQUE-ASSESSMENT-ANSWER"
    await generate_companion_response(
        "Where should I look next?", {"name": answer, "mood": answer}, level
    )
    await LLMRouter().generate_hint(
        {**SCENARIO, "answer_key": answer},
        {"hint_level": level, "evidence_collected": [answer], "decisions_made": [answer]},
    )

    for call in fake.calls:
        system, user = call["messages"]
        assert instruction in system["content"]
        assert "Never state, select, or confirm the final answer" in system["content"]
        assert answer not in system["content"] + user["content"]
