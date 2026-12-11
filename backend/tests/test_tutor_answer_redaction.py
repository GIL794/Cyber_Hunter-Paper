from unittest.mock import AsyncMock

import pytest

from backend.api.ai_companion import generate_companion_response


@pytest.mark.asyncio
@pytest.mark.parametrize("level", ["low", "medium", "high", "critical"])
async def test_tutor_redacts_a_mocked_model_answer_for_every_support_level(monkeypatch, level):
    model = AsyncMock(return_value="Try **Compare the sealed manifest** next.")
    monkeypatch.setattr("backend.api.ai_companion.ai_client.chat_with_ai_companion", model)
    response = await generate_companion_response(
        "Show me where to look.", {}, level, answer_keys={"Compare the sealed manifest"},
    )
    assert "[REDACTED]" in response
    assert "compare the sealed manifest" not in response.casefold()
    assert "compare the sealed manifest" not in model.await_args.kwargs["context"]["system"].casefold()
