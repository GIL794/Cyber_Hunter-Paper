"""Integration tests for backend/api/scenarios.py (needs the MongoDB test database fixtures)."""

import asyncio

import pytest
from pymongo import AsyncMongoClient, MongoClient

from backend.api import scenarios as scenarios_module
from backend.api.scenarios import calculate_equipment_bonuses
from backend.config import settings

SCENARIO = "phishing_email_investigation_2026"


def _h(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def raw_db(client):
    mongo = MongoClient(settings.MONGODB_URL, serverSelectionTimeoutMS=5000)
    db = mongo[settings.MONGODB_DB_NAME]
    yield db
    db.xapi_statements.delete_many({"object.id": {"$regex": f"scenarios/{SCENARIO}/intro"}})
    mongo.close()


# ---- pure helper ----

def test_equipment_bonuses_without_avatar_are_neutral():
    b = calculate_equipment_bonuses(None)
    assert b["health_bonus"] == 0 and b["xp_bonus"] == 0
    assert b["skill_multipliers"] == {"technical": 1.0, "social": 1.0, "analytical": 1.0}


def test_equipment_bonuses_stack_across_slots():
    b = calculate_equipment_bonuses(
        {"equipment": {"tool": "advanced_scanner", "armor": "encryption_shield", "misc": "unknown_item", "empty": None}}
    )
    assert b["health_bonus"] == 50
    assert b["xp_bonus"] == pytest.approx(0.1)
    assert b["skill_multipliers"]["technical"] == pytest.approx(1.2 * 1.1)


def test_equipment_bonuses_with_no_equipment_key():
    assert calculate_equipment_bonuses({})["health_bonus"] == 0


# ---- public endpoints ----

def test_ai_available_reports_feature_flags(client, monkeypatch):
    for key in ("OPENAI_API_KEY", "OPENROUTER_API_KEY", "GOOGLE_AI_API_KEY", "GROQ_API_KEY"):
        monkeypatch.setattr(settings, key, "", raising=False)
    off = client.get("/api/scenarios/ai-available").json()
    assert off["ai_available"] is False and off["features"]["hints"] is False
    monkeypatch.setattr(settings, "GROQ_API_KEY", "fake-key-for-test", raising=False)
    on = client.get("/api/scenarios/ai-available").json()
    assert on["ai_available"] is True


def test_list_scenarios_adds_scenario_id(client):
    r = client.get("/api/scenarios/")
    assert r.status_code == 200
    items = r.json()
    assert items
    assert all("scenario_id" in s for s in items)


@pytest.mark.asyncio
async def test_concurrent_scenario_seeding_creates_one_default(_use_test_db, monkeypatch):
    async with AsyncMongoClient(settings.MONGODB_URL) as mongo:
        db = mongo[settings.MONGODB_DB_NAME]
        await db.scenarios.delete_one({"_id": SCENARIO})
        collection_type = type(db.scenarios)
        count_documents = collection_type.count_documents
        both_reads = asyncio.Barrier(2)

        async def count_before_write(collection, query):
            count = await count_documents(collection, query)
            await asyncio.wait_for(both_reads.wait(), timeout=5)
            return count

        with monkeypatch.context() as patch:
            patch.setattr(collection_type, "count_documents", count_before_write)
            await asyncio.gather(*(scenarios_module.lazy_seed_scenarios(db) for _ in range(2)))

        assert await db.scenarios.count_documents({"_id": SCENARIO}) == 1


def test_get_scenario_detail_and_unknown_is_404(client):
    ok = client.get(f"/api/scenarios/{SCENARIO}")
    assert ok.status_code == 200
    assert ok.json()["chapters"] is not None
    assert client.get("/api/scenarios/does_not_exist_zzz").status_code == 404


def test_get_scenario_detail_for_logged_in_user_has_recommended_difficulty(client, user_token):
    r = client.get(f"/api/scenarios/{SCENARIO}", headers=_h(user_token))
    assert r.status_code == 200
    assert "recommended_difficulty" in r.json()


def test_intro_returns_default_template_or_stored_intro(client):
    r = client.get(f"/api/scenarios/{SCENARIO}/intro")
    assert r.status_code == 200
    assert r.json()["scenario_id"] == SCENARIO
    assert r.json()["intro"]
    assert client.get("/api/scenarios/does_not_exist_zzz/intro").status_code == 404


# ---- intro tracking ----

def test_intro_tracking_requires_authentication(client):
    assert client.post(f"/api/scenarios/{SCENARIO}/intro/start").status_code in (401, 403)


def test_intro_events_are_stored_as_xapi_statements(client, user_token, raw_db):
    h = _h(user_token)
    assert client.post(f"/api/scenarios/{SCENARIO}/intro/start", headers=h).status_code == 200
    assert client.post(f"/api/scenarios/{SCENARIO}/intro/choice", json={"choice_id": "a", "node_id": "n1"}, headers=h).status_code == 200
    assert client.post(f"/api/scenarios/{SCENARIO}/intro/skip", headers=h).status_code == 200
    assert client.post(f"/api/scenarios/{SCENARIO}/intro/complete", headers=h).status_code == 200
    verbs = {
        d["verb"]["display"]["en-US"]
        for d in raw_db.xapi_statements.find({"object.id": {"$regex": f"scenarios/{SCENARIO}/intro"}})
    }
    assert {"experienced", "answered", "skipped", "completed"} <= verbs


# ---- start ----

def test_start_scenario_creates_progress_then_reports_in_progress(client, user_token):
    h = _h(user_token)
    first = client.post(f"/api/scenarios/{SCENARIO}/start", headers=h)
    assert first.status_code == 200
    assert first.json()["message"] == "Scenario started"
    assert "equipment_bonuses" in first.json()
    second = client.post(f"/api/scenarios/{SCENARIO}/start", headers=h)
    assert second.json()["message"] == "Scenario already in progress"
    assert second.json()["progress_id"] == first.json()["progress_id"]


def test_start_unknown_scenario_is_404(client, user_token):
    assert client.post("/api/scenarios/does_not_exist_zzz/start", headers=_h(user_token)).status_code == 404


# ---- hint ----

def test_hint_uses_ai_reply_when_available(client, user_token, monkeypatch):
    async def fake_hint(ctx, progress):
        return "Check the sender domain."

    monkeypatch.setattr(scenarios_module.ai_client, "generate_hint", fake_hint)
    r = client.post(f"/api/scenarios/{SCENARIO}/hint", headers=_h(user_token))
    assert r.status_code == 200
    assert r.json() == {"hint": "Check the sender domain.", "ai_generated": True, "source": "llm_router"}


def test_hint_falls_back_to_static_text_when_ai_fails(client, user_token, monkeypatch):
    async def broken(ctx, progress):
        raise RuntimeError("provider unavailable")

    monkeypatch.setattr(scenarios_module.ai_client, "generate_hint", broken)
    r = client.post(f"/api/scenarios/{SCENARIO}/hint", headers=_h(user_token))
    assert r.status_code == 200
    body = r.json()
    assert body["hint"]
    assert body.get("ai_generated") is False


def test_hint_unknown_scenario_is_404(client, user_token):
    assert client.post("/api/scenarios/does_not_exist_zzz/hint", headers=_h(user_token)).status_code == 404
