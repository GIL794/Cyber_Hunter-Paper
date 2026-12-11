"""Privacy checks for shipped application behaviour.

Retention, export and delete checks that depend on the operator-only
learner-data tool (``backend/scripts/manage_learner_data.py``, omitted from
this public snapshot) are not part of the public tree; they are preserved
outside the snapshot in the private review pack.
"""
import logging

from bson import ObjectId
from pymongo import AsyncMongoClient
import pytest

from backend.api.ai_companion import _log_ai_safety_event
from backend.config import settings


def test_log_records_redact_credentials_and_emails(caplog):
    logger = logging.getLogger("test.redaction")
    try:
        raise RuntimeError("password=example-pass, email=person@example.test")
    except RuntimeError:
        logger.exception("Authorization: Bearer example-access-token\nCookie: refresh_token=example-cookie")
    for value in ("example-pass", "person@example.test", "example-access-token", "example-cookie"):
        assert value not in caplog.text


@pytest.mark.asyncio
async def test_safety_events_store_prompt_hash_and_omit_excerpt(_use_test_db):
    async with AsyncMongoClient(settings.MONGODB_URL) as mongo:
        db = mongo[settings.MONGODB_DB_NAME]
        user = str(ObjectId())
        await _log_ai_safety_event(db, user, "Private test prompt", True, True, "test")
        event = await db.ai_safety_events.find_one({"user_id": user})
        assert event["prompt_hash"] and "prompt_excerpt" not in event
        assert event["reason_code"] == "test"
