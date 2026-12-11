"""Tests for backend/api/skills.py: category mapping (pure) and the intro-check endpoint (needs MongoDB test fixtures)."""

import pytest
from pymongo import MongoClient

from backend.api.skills import map_skill_to_category
from backend.config import settings

SCENARIO = "phishing_email_investigation_2026"


def _h(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.parametrize(
    "name,category",
    [
        ("Network Analysis", "network_verification"),
        ("Firewall rules", "network_verification"),
        ("IP address analysis", "network_verification"),
        ("Description reading", "forensics_evidence"),
        ("Script review", "forensics_evidence"),
        ("Recipient check", "forensics_evidence"),
        ("Malware sandbox", "forensics_evidence"),
        ("Email Headers", "forensics_evidence"),
        ("Threat Intelligence", "threat_intelligence"),
        ("OSINT", "threat_intelligence"),
        ("Social Engineering", "social_influence"),
        ("Briefing", "social_influence"),
        ("Something unrecognised", "forensics_evidence"),
    ],
)
def test_map_skill_to_category(name, category):
    assert map_skill_to_category(name) == category


def test_map_skill_is_case_insensitive():
    assert map_skill_to_category("NETWORK TRAFFIC") == "network_verification"


def _payload(**over):
    body = {
        "scenario_id": SCENARIO,
        "node_id": "n1",
        "choice_id": "c1",
        "skill_name": "Network Analysis",
        "difficulty": 12,
        "success": True,
        "roll_total": 15,
        "xp_awarded": 10,
    }
    body.update(over)
    return body


@pytest.fixture
def raw_db(client):
    mongo = MongoClient(settings.MONGODB_URL, serverSelectionTimeoutMS=5000)
    db = mongo[settings.MONGODB_DB_NAME]
    yield db
    db.intro_skill_checks.delete_many({"node_id": {"$in": ["n1", "n2", "n3", "n4"]}})
    mongo.close()


def test_intro_check_requires_authentication(client):
    assert client.post("/api/skills/intro-check", json=_payload()).status_code in (401, 403)


def test_intro_check_rejects_missing_fields(client, user_token):
    r = client.post("/api/skills/intro-check", json={"scenario_id": SCENARIO}, headers=_h(user_token))
    assert r.status_code == 422


def test_intro_check_awards_xp_and_records_event(client, user_token, raw_db):
    before = client.get("/api/users/me", headers=_h(user_token)).json()
    r = client.post("/api/skills/intro-check", json=_payload(), headers=_h(user_token))
    assert r.status_code == 200
    assert r.json()["message"] == "Intro skill check recorded"
    after = client.get("/api/users/me", headers=_h(user_token)).json()
    assert after["xp"] == before.get("xp", 0) + 10
    assert after["game_stats"]["skill_points"]["network_verification"] >= 3  # max(1, 12 // 5) + 2
    assert raw_db.intro_skill_checks.count_documents({"node_id": "n1", "skill_category": "network_verification"}) == 1


def test_failed_check_gives_no_success_bonus(client, user_token, raw_db):
    r = client.post(
        "/api/skills/intro-check",
        json=_payload(node_id="n2", success=False, skill_name="Threat Intelligence", difficulty=3),
        headers=_h(user_token),
    )
    assert r.status_code == 200
    me = client.get("/api/users/me", headers=_h(user_token)).json()
    assert me["game_stats"]["skill_points"]["threat_intelligence"] == 1  # max(1, 3 // 5), no bonus


def test_three_network_successes_unlock_advanced_scanner(client, user_token, raw_db):
    for node in ("n1", "n2", "n3"):
        r = client.post("/api/skills/intro-check", json=_payload(node_id=node), headers=_h(user_token))
        assert r.status_code == 200
    uid = client.get("/api/users/me", headers=_h(user_token)).json()["user_id"]
    from bson import ObjectId
    avatar = raw_db.avatars.find_one({"user_id": ObjectId(uid)})
    assert avatar is not None
    assert "advanced_scanner" in avatar.get("unlocked_items", [])
