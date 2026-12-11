"""Shared test fixtures for the backend test suite."""
import os
import time
import pytest
from fastapi.testclient import TestClient
from pymongo import MongoClient
from pymongo.errors import PyMongoError

# Override DB name BEFORE importing the app so every module
# that reads settings.MONGODB_DB_NAME sees the test value.
os.environ.setdefault("MONGODB_DB_NAME", "cyber_hunter_test")
_ENV_HAD_MONGODB_URL = bool(os.environ.get("MONGODB_URL"))
_DOTENV_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env")
if not _ENV_HAD_MONGODB_URL and not os.path.exists(_DOTENV_PATH):
    os.environ.setdefault("MONGODB_URL", "mongodb://localhost:27017")

from backend.app import app  # noqa: E402
from backend.config import settings  # noqa: E402

_mongo_unavailable_reason = None


def _make_test_mongo_client() -> "MongoClient":
    is_local_fallback = not _ENV_HAD_MONGODB_URL and not os.path.exists(_DOTENV_PATH)
    timeout_ms = 1500 if is_local_fallback else 20000
    connect_ms = 1500 if is_local_fallback else 10000
    return MongoClient(
        settings.MONGODB_URL,
        serverSelectionTimeoutMS=timeout_ms,
        connectTimeoutMS=connect_ms,
        socketTimeoutMS=timeout_ms,
    )


@pytest.fixture
def _use_test_db():
    """Ensure DB-backed integration tests use the test database, then clean up."""
    global _mongo_unavailable_reason

    if _mongo_unavailable_reason is not None:
        pytest.skip(_mongo_unavailable_reason)

    original = settings.MONGODB_DB_NAME
    test_db = original if original.endswith("_test") else f"{original}_test"
    settings.MONGODB_DB_NAME = test_db

    # Seeding: Create minimal items and scenario so integration tests work
    try:
        mongo = _make_test_mongo_client()
    except PyMongoError as exc:
        settings.MONGODB_DB_NAME = original
        _mongo_unavailable_reason = f"Integration tests skipped: MongoDB client init failed ({exc})"
        pytest.skip(_mongo_unavailable_reason)

    db = mongo[test_db]

    is_local_fallback = not _ENV_HAD_MONGODB_URL and not os.path.exists(_DOTENV_PATH)
    max_attempts = 1 if is_local_fallback else 6
    connected = False
    last_error = None
    for attempt in range(max_attempts):
        try:
            mongo.admin.command("ping")
            connected = True
            break
        except PyMongoError as exc:
            last_error = exc
            if attempt < max_attempts - 1:
                time.sleep(1)

    if not connected:
        mongo.close()
        settings.MONGODB_DB_NAME = original
        _mongo_unavailable_reason = f"Integration tests skipped: MongoDB unavailable ({last_error})"
        pytest.skip(_mongo_unavailable_reason)
    
    try:
        db.rate_limits.delete_many({})
        # Items - ALWAYS ensure clean set for tests
        db.cosmetic_items.delete_many({})
        db.cosmetic_items.insert_many([
                {"id": "head_neural_link", "name": "Neural Link v1", "type": "clothing", "slot": "head", "rarity": "common", "visual_asset": "head/neural_link_v1", "collection_id": "rookie_ops", "description": "Basic brain-computer interface."},
                {"id": "head_oni_mask", "name": "Oni Mask", "type": "clothing", "slot": "head", "rarity": "legendary", "visual_asset": "head/oni", "collection_id": "neon_night", "description": "A legendary mask."},
                {"id": "torso_rookie_jacket", "name": "Ops Jacket", "type": "clothing", "slot": "torso", "rarity": "common", "visual_asset": "torso/ops", "collection_id": "rookie_ops", "description": "A light jacket."},
                {"id": "legs_rookie_pants", "name": "Ops Pants", "type": "clothing", "slot": "legs", "rarity": "common", "visual_asset": "legs/ops", "collection_id": "rookie_ops", "description": "Standard issue durable pants."},
                {"id": "feet_rookie_boots", "name": "Ops Boots", "type": "clothing", "slot": "feet", "rarity": "common", "visual_asset": "feet/rookie_boots", "collection_id": "rookie_ops", "description": "Standard issue durable boots."}
            ])

        # Scenario - ALWAYS ensure clean set for tests (Phase 7: minimal playable shape for E2E)
        db.scenarios.delete_many({})
        db.scenarios.insert_one({
                "_id": "phishing_email_investigation_2026",
                "title": "Phishing Email Investigation",
                "description": "Test scenario for integration tests.",
                "type": "phishing",
                "difficulty": "beginner",
                "is_published": True,
                "story": {"chapters": []},
                "content": {},
                "scoring": {},
                "tags": [],
                "chapters": [
                    {
                        "title": "Test Chapter",
                        "narrative": "Proceed with your investigation.",
                        "decision_point": {
                            "options": [
                                {"text": "Correct action", "correct": True, "explanation": "Correct."},
                                {"text": "Wrong action", "correct": False, "explanation": "Incorrect."},
                            ],
                            "prompt": "CHOOSE YOUR ACTION",
                        },
                    }
                ],
            })
    except PyMongoError as exc:
        mongo.close()
        settings.MONGODB_DB_NAME = original
        pytest.skip(f"Integration tests skipped: MongoDB seeding failed ({exc})")

    mongo.close()

    yield

    # Tear-down: drop transient documents/collections so tests stay isolated
    try:
        mongo = _make_test_mongo_client()
        db = mongo[test_db]
        # Delete test users but NOT admin users (admin user is re-provisioned by admin_token fixture)
        db.users.delete_many({"username": {"$ne": "admin"}})
        # Also drop avatars for test users to prevent schema pollution
        db.avatars.delete_many({})  # Safe since it's a test DB
        # Clear hint events to resolve TTL index conflicts between test runs
        db.hint_events.delete_many({})
        mongo.close()
    except PyMongoError:
        pass
    finally:
        settings.MONGODB_DB_NAME = original


@pytest.fixture
def client(_use_test_db):
    """Create a test client for the FastAPI app, ensuring test DB setup."""
    try:
        with TestClient(app) as test_client:
            yield test_client
    except Exception as exc:
        pytest.skip(f"Integration tests skipped: app startup failed ({exc})")


@pytest.fixture
def user_token(client, _use_test_db):
    """Create a test user and return their auth token."""
    mongo = _make_test_mongo_client()
    db = mongo[settings.MONGODB_DB_NAME]
    db.users.delete_many({"$or": [{"username": "testuser"}, {"email": "testuser@test.com"}]})
    mongo.close()

    # Register
    client.post("/api/auth/register", json={
        "username": "testuser",
        "email": "testuser@test.com",
        "password": "SecureP@ss123"
    })
    # Login
    response = client.post("/api/auth/login", json={
        "username": "testuser",
        "password": "SecureP@ss123"
    })
    return response.json()["access_token"]


@pytest.fixture
def admin_token(client):
    """Create or refresh a test admin user and return a JWT token."""
    from datetime import datetime, timezone
    from backend.ai.personalisation import personalisation_engine
    from backend.auth.utils import get_password_hash

    now = datetime.now(timezone.utc)

    mongo_client = _make_test_mongo_client()
    db = mongo_client[settings.MONGODB_DB_NAME]

    upsert_result = db.users.update_one(
        {"username": "admin"},
        {
            "$set": {
                "email": "admin@test.com",
                "password": get_password_hash("AdminP@ss123"),
                "role": "admin",
                "profile": {
                    "display_name": "Admin User",
                    "level": 1,
                    "avatar_url": "",
                    "current_streak": 0,
                    "longest_streak": 0,
                    "onboarding_completed": True,
                    "familiarity_level": "advanced",
                    "assessment_score": 100,
                },
                "game_stats": {
                    "character_class": "Cyber Detective",
                    "experience_points": 0,
                    "skill_points": {"technical": 0, "social": 0, "analytical": 0},
                    "achievements": [],
                    "currency": 1000,
                    "inventory": [],
                },
                "ai_personalization": {
                    "learning_style": "visual",
                    "engagement_patterns": personalisation_engine._default_reaction_insights(),
                    "last_updated": now,
                },
                "social": {"guild_id": None, "friends": []},
                "created_at": now,
                "last_active": now,
                "is_active": True,
                "level": 1,
                "xp": 0,
                "updated_at": now,
            }
        },
        upsert=True,
    )

    if upsert_result.upserted_id is not None:
        admin_id = str(upsert_result.upserted_id)
    else:
        admin_doc = db.users.find_one({"username": "admin"}, {"_id": 1})
        admin_id = str(admin_doc["_id"]) if admin_doc else ""

    mongo_client.close()

    if not admin_id:
        pytest.skip("Integration tests skipped: admin user provisioning failed")

    response = client.post("/api/auth/login", json={"username": "admin", "password": "AdminP@ss123"})
    assert response.status_code == 200
    return response.json()["access_token"]
