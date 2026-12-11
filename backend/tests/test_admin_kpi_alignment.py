from datetime import datetime, timezone

from pymongo import MongoClient
from bson import ObjectId

from backend.config import settings
from backend.auth.utils import verify_token


def test_admin_kpi_report_has_readiness_gates_and_attribution(admin_token, client):
    mongo = MongoClient(settings.MONGODB_URL)
    db = mongo[settings.MONGODB_DB_NAME]

    token_payload = verify_token(admin_token)
    assert token_payload is not None
    uid = token_payload.get("user_id")
    assert uid
    assert ObjectId.is_valid(uid)

    now = datetime.now(timezone.utc)

    db.users.update_one(
        {"_id": ObjectId(uid)},
        {
            "$set": {
                "username": "admin",
                "email": "admin@test.com",
                "role": "admin",
                "is_active": True,
                "created_at": now,
                "last_active": now,
                "updated_at": now,
            }
        },
        upsert=True,
    )

    db.user_progress.update_one(
        {"user_id": uid, "scenario_id": "scenario_A"},
        {
            "$set": {
                "user_id": uid,
                "scenario_id": "scenario_A",
                "status": "completed",
                "hints_used": 1,
                "performance_metrics": {"total_duration": 12, "accuracy_score": 0.78},
                "scoring": {"final_score": 82},
                "updated_at": now,
                "adaptation_trace": {
                    "personalization": {
                        "reason_codes": ["stable_progress_signal"],
                        "confidence": 0.7,
                        "provenance": {"decision_style": {"source": "inferred"}},
                    }
                },
            }
        },
        upsert=True,
    )
    db.quiz_results.insert_one({"pre_score": 40, "post_score": 70})
    db.ai_safety_events.insert_one({"blocked": True})
    mongo.close()

    response = client.get(
        "/api/admin/kpi-report",
        headers={"Authorization": f"Bearer {admin_token}"},
    )

    assert response.status_code == 200
    body = response.json()
    assert "readiness_gates" in body
    assert "attribution_accuracy" in body
    assert "learning_uplift" in body["readiness_gates"]
    assert "attribution_reason_codes" in body["readiness_gates"]


def test_admin_can_set_user_policy_variant(admin_token, client):
    token_payload = verify_token(admin_token)
    assert token_payload is not None
    user_id = str(token_payload.get("user_id") or "")
    assert user_id
    assert ObjectId.is_valid(user_id)

    mongo = MongoClient(settings.MONGODB_URL)
    db = mongo[settings.MONGODB_DB_NAME]
    now = datetime.now(timezone.utc)
    db.users.update_one(
        {"_id": ObjectId(user_id)},
        {
            "$set": {
                "username": "admin",
                "email": "admin@test.com",
                "role": "admin",
                "is_active": True,
                "created_at": now,
                "last_active": now,
                "updated_at": now,
            }
        },
        upsert=True,
    )
    mongo.close()

    response = client.patch(
        f"/api/admin/users/{user_id}/policy-variant",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"policy_variant": "weighted_hysteresis_v1b"},
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["policy_variant"] == "weighted_hysteresis_v1b"
