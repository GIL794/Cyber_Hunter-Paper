"""Integration tests for backend/api/analytics.py (needs the MongoDB test database fixtures)."""

from datetime import datetime, timedelta, UTC

import pytest
from pymongo import MongoClient

from backend.config import settings

SCENARIO = "phishing_email_investigation_2026"
BASE = "https://cyber-hunter.edu"


def _h(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def raw_db(client):
    mongo = MongoClient(settings.MONGODB_URL, serverSelectionTimeoutMS=5000)
    db = mongo[settings.MONGODB_DB_NAME]
    yield db
    db.xapi_statements.delete_many({"_test_marker": True})
    db.quiz_results.delete_many({"_test_marker": True})
    mongo.close()


def _me(client, token):
    return client.get("/api/users/me", headers=_h(token)).json()["user_id"]


def _stmt(user_id, verb, object_suffix, ts, **extra):
    doc = {
        "_test_marker": True,
        "actor": {"name": "Test Agent", "account": {"name": user_id}},
        "verb": {"display": {"en-US": verb}},
        "object": {
            "id": f"{BASE}/scenarios/{SCENARIO}/{object_suffix}",
            "definition": {"name": {"en-US": "Test object"}},
        },
        "timestamp": ts,
    }
    doc.update(extra)
    return doc


def test_analytics_requires_authentication(client):
    assert client.get(f"/api/analytics/me/{SCENARIO}").status_code in (401, 403)


def test_analytics_without_statements_returns_insufficient_data(client, user_token):
    r = client.get(f"/api/analytics/me/{SCENARIO}", headers=_h(user_token))
    assert r.status_code == 200
    body = r.json()
    assert body["data_state"] == "insufficient_data"
    assert body["overall_progress"] == 0
    assert body["score_breakdown"]["max_score"] == 200
    assert set(body["bloom_mastery"]) == {"remember", "understand", "apply", "analyze", "evaluate", "create"}


def test_analytics_for_another_user_is_denied(client, user_token):
    other = "0" * 24
    r = client.get(f"/api/analytics/{other}/{SCENARIO}", headers=_h(user_token))
    assert r.status_code in (401, 403)


def test_analytics_computes_metrics_from_statements(client, user_token, raw_db):
    uid = _me(client, user_token)
    t0 = datetime.now(UTC) - timedelta(minutes=10)
    ext = f"{BASE}/extensions"
    docs = [
        _stmt(uid, "experienced", "intro", t0),
        _stmt(uid, "completed", "intro", t0 + timedelta(seconds=30)),
        _stmt(
            uid, "answered", "chapter-1", t0 + timedelta(minutes=1),
            result={
                "success": True,
                "score": {"raw": 40, "scaled": 0.8},
                "extensions": {f"{ext}/bloom-level": "understand"},
            },
            context={"extensions": {f"{ext}/chapter": 1}},
        ),
        _stmt(
            uid, "answered", "chapter-2", t0 + timedelta(minutes=3),
            result={"success": False, "score": {"raw": 10, "scaled": 0.2}},
            context={"extensions": {f"{ext}/chapter": 2}},
        ),
        _stmt(uid, "requested-hint", "chapter-2", t0 + timedelta(minutes=2)),
    ]
    raw_db.xapi_statements.insert_many(docs)

    r = client.get(f"/api/analytics/me/{SCENARIO}", headers=_h(user_token))
    assert r.status_code == 200
    b = r.json()
    assert b["hints_used"] == 1
    assert b["decision_accuracy"] == 50
    assert b["completion_time"] == 120  # first to last non-intro statement
    assert b["score_breakdown"]["base_score"] == 50
    assert b["score_breakdown"]["time_bonus"] == 20
    assert b["score_breakdown"]["hint_penalty"] == -5
    assert b["score_breakdown"]["total_score"] == 65
    assert [p["chapter"] for p in b["performance_trend"]] == [1, 2]
    assert b["bloom_mastery"]["understand"] == pytest.approx(0.8)
    assert b["intro_metrics"]["started"] is True
    assert b["intro_metrics"]["completed"] is True
    assert b["intro_global"]["totals"]["started"] >= 1
    assert b["intro_global"]["totals"]["avg_duration_seconds"] >= 0


def test_ticker_empty_then_shows_latest_event(client, user_token, raw_db):
    assert client.get("/api/analytics/ticker", headers=_h(user_token)).json() == {"events": []}
    uid = _me(client, user_token)
    raw_db.xapi_statements.insert_one(_stmt(uid, "experienced", "intro", datetime.now(UTC)))
    events = client.get("/api/analytics/ticker", headers=_h(user_token)).json()["events"]
    assert len(events) == 1
    assert events[0].startswith("Test Agent")


def test_post_quiz_stores_result_with_pre_score(client, user_token, raw_db):
    payload = {"score": 80, "scenario_id": SCENARIO, "timestamp": datetime.now(UTC).isoformat()}
    r = client.post("/api/analytics/me/post-quiz", json=payload, headers=_h(user_token))
    assert r.status_code == 200
    assert r.json()["saved"] is True
    assert r.json()["post_score"] == 80
    uid = _me(client, user_token)
    raw_db.quiz_results.update_many({"user_id": uid}, {"$set": {"_test_marker": True}})


def test_post_quiz_rejects_out_of_range_score(client, user_token):
    payload = {"score": 101, "scenario_id": SCENARIO, "timestamp": datetime.now(UTC).isoformat()}
    r = client.post("/api/analytics/me/post-quiz", json=payload, headers=_h(user_token))
    assert r.status_code == 422
