"""Unit tests for the learner-state, concept-mapping and staleness services.

They use a small in-memory fake database, so no MongoDB and no network are needed.
"""
import asyncio
from datetime import datetime, timedelta, UTC

from bson import ObjectId

from backend.services.concept_mapping import ConceptMapper, CYBERSECURITY_TAXONOMY
from backend.services.learner_state_stability import LearnerStateStabilityAnalyzer as LSS
from backend.services.personalization_staleness import PersonalizationStalenessDetector as PSD


def run(coro):
    return asyncio.run(coro)


class Cursor:
    def __init__(self, docs):
        self.docs = docs

    async def to_list(self, n):
        return self.docs[:n]


def _match(doc, query):
    for k, v in query.items():
        if k == "_meta.concept_tags":
            pat = v["$regex"].strip("^$").lower()
            tags = [t.lower() for t in doc.get("_meta", {}).get("concept_tags", [])]
            if pat not in tags:
                return False
        elif isinstance(v, dict) and "$in" in v:
            if doc.get(k) not in v["$in"]:
                return False
        elif isinstance(v, dict) and "$nin" in v:
            if doc.get(k) in v["$nin"]:
                return False
        elif doc.get(k) != v:
            return False
    return True


class Coll:
    def __init__(self, docs=None):
        self.docs = docs or []

    async def find_one(self, query, projection=None):
        return next((d for d in self.docs if _match(d, query)), None)

    def find(self, query=None):
        return Cursor([d for d in self.docs if _match(d, query or {})])

    async def distinct(self, field, query=None):
        return [d[field] for d in self.docs if _match(d, query or {})]


class FakeDB:
    def __init__(self, **colls):
        for name, docs in colls.items():
            setattr(self, name, Coll(docs))


def iso(days_ago):
    return (datetime.now(UTC) - timedelta(days=days_ago)).isoformat()


def events(accs, days_ago=1):
    return [{"timestamp": iso(days_ago), "supporting_metrics": {"weighted_accuracy": a}} for a in accs]


UID = ObjectId()


def user_with(events_list=None, last_updated=None):
    pers = {"adaptation_events": events_list or []}
    if last_updated is not None:
        pers["profile_state"] = {"last_updated": last_updated}
    return {"_id": UID, "ai_personalization": pers}


# ---------- learner_state_stability ----------

def test_stability_error_paths():
    assert run(LSS.compute_stable_mastery_profile(FakeDB(users=[]), "bad"))["reason"] == "invalid_user_id"
    assert run(LSS.compute_stable_mastery_profile(FakeDB(users=[]), str(UID)))["reason"] == "user_not_found"
    db = FakeDB(users=[{"_id": UID, "ai_personalization": "x"}])
    assert run(LSS.compute_stable_mastery_profile(db, str(UID)))["reason"] == "invalid_personalization_structure"
    db = FakeDB(users=[user_with(events(([0.5, 0.6])))])
    assert run(LSS.compute_stable_mastery_profile(db, str(UID)))["reason"] == "insufficient_recent_data"
    old = FakeDB(users=[user_with(events([0.5, 0.6, 0.7], days_ago=40))])
    assert run(LSS.compute_stable_mastery_profile(old, str(UID)))["reason"] == "insufficient_recent_data"
    no_acc = [{"timestamp": iso(1), "supporting_metrics": {}} for _ in range(3)]
    db = FakeDB(users=[user_with(no_acc)])
    assert run(LSS.compute_stable_mastery_profile(db, str(UID)))["reason"] == "insufficient_accuracy_data"


def test_stability_stable_and_volatile():
    db = FakeDB(users=[user_with(events([0.70, 0.72, 0.75, 0.78]))])
    r = run(LSS.compute_stable_mastery_profile(db, str(UID)))
    assert r["stable"] and r["trend_direction"] == "improving" and r["recent_accuracy"] == 0.78
    assert r["confidence"] == 0.4
    db = FakeDB(users=[user_with(events([0.9, 0.5, 0.3]))])
    r = run(LSS.compute_stable_mastery_profile(db, str(UID)))
    assert not r["stable"] and r["confidence"] == 0.0 and r["trend_direction"] == "declining"
    db = FakeDB(users=[user_with(events([0.6, 0.7, 0.6]))])
    assert run(LSS.compute_stable_mastery_profile(db, str(UID)))["trend_direction"] == "stable"


def test_level_up_decisions():
    ev = events([0.78, 0.80, 0.82])
    db = FakeDB(users=[user_with(ev)], ai_companions=[{"user_id": UID, "level": 2}])
    r = run(LSS.should_trigger_companion_level_up(db, str(UID)))
    assert r["trigger_level_up"] and r["next_level"] == 3
    db = FakeDB(users=[user_with(ev)], ai_companions=[{"user_id": UID, "level": 4}])
    r = run(LSS.should_trigger_companion_level_up(db, str(UID)))
    assert not r["trigger_level_up"] and r["reason"] == "mastery_threshold_not_met"
    db = FakeDB(users=[user_with(ev)], ai_companions=[])
    assert run(LSS.should_trigger_companion_level_up(db, str(UID)))["current_level"] == 1
    db = FakeDB(users=[])
    r = run(LSS.should_trigger_companion_level_up(db, str(UID)))
    assert not r["trigger_level_up"] and "profile_not_stable" in r["reason"]


def test_progression_profile():
    for lvl, name in [(1, "Apprentice"), (2, "Analyst"), (3, "Strategist"), (4, "Master"), (9, "Apprentice")]:
        assert LSS.compute_companion_progression_profile(lvl, 0.7)["level_name"] == name


# ---------- concept_mapping ----------

def test_scenario_concepts():
    assert ConceptMapper.get_scenario_concepts({"_meta": {"concept_tags": [" Phishing ", 3]}}) == ["phishing"]
    assert ConceptMapper.get_scenario_concepts({"_meta": "x"}) == []
    assert ConceptMapper.get_scenario_concepts({"_meta": {"concept_tags": "x"}}) == []
    assert ConceptMapper.get_scenario_concepts({}) == []


def _scen(tag):
    return {"_id": ObjectId(), "title": tag, "_meta": {"concept_tags": [tag]}}


def _prog(sid, acc, status="completed"):
    return {"user_id": UID, "scenario_id": sid, "status": status,
            "performance_metrics": {"accuracy_score": acc}}


def test_concept_mastery_paths():
    cm = ConceptMapper.compute_concept_mastery
    assert run(cm(FakeDB(), str(UID), "nonsense"))["mastery_level"] == "unknown_concept"
    assert run(cm(FakeDB(), "bad", "phishing"))["mastery_level"] == "invalid_user_id"
    s = _scen("phishing")
    assert run(cm(FakeDB(scenarios=[], user_progress=[]), str(UID), "phishing"))["mastery_level"] == "no_scenarios_found"
    assert run(cm(FakeDB(scenarios=[s], user_progress=[]), str(UID), "phishing"))["mastery_level"] == "not_attempted"
    db = FakeDB(scenarios=[s], user_progress=[_prog(s["_id"], 0.9, "started")])
    assert run(cm(db, str(UID), "phishing"))["mastery_level"] == "attempted_not_completed"
    for acc, level in [(0.9, "advanced"), (0.65, "intermediate"), (0.3, "beginner")]:
        db = FakeDB(scenarios=[s], user_progress=[_prog(s["_id"], acc)])
        assert run(cm(db, str(UID), "phishing"))["mastery_level"] == level
    d = {"user_id": UID, "scenario_id": s["_id"], "status": "completed"}
    assert run(cm(FakeDB(scenarios=[s], user_progress=[d]), str(UID), "Phishing "))["mastery_score"] == 0.5


def test_transfer_signal_and_all():
    a, b = _scen("phishing"), _scen("social_engineering")
    db = FakeDB(scenarios=[a, b], user_progress=[_prog(a["_id"], 0.9), _prog(b["_id"], 0.8)])
    r = run(ConceptMapper.compute_transfer_signal(db, str(UID), "phishing", "social_engineering"))
    assert r["transfer_detected"] and r["transfer_strength"] == 0.3
    db2 = FakeDB(scenarios=[a, b], user_progress=[_prog(a["_id"], 0.5), _prog(b["_id"], 0.8)])
    r = run(ConceptMapper.compute_transfer_signal(db2, str(UID), "phishing", "social_engineering"))
    assert not r["transfer_detected"] and r["transfer_strength"] == 0.0
    allr = run(ConceptMapper.compute_all_transfer_signals(db, str(UID)))
    assert allr["transfer_count"] >= 1 and allr["strongest_transfer"] is not None
    empty = run(ConceptMapper.compute_all_transfer_signals(FakeDB(scenarios=[], user_progress=[]), str(UID)))
    assert empty["transfer_count"] == 0 and empty["strongest_transfer"] is None


def test_recommendations_with_transfer():
    f = ConceptMapper.get_scenario_recommendations_with_transfer
    assert run(f(FakeDB(), "bad")) == []
    done, new1 = _scen("phishing"), _scen("social_engineering")
    new2 = _scen("network_security")
    db = FakeDB(scenarios=[done, new1, new2], user_progress=[_prog(done["_id"], 0.95)])
    recs = run(f(db, str(UID)))
    assert [r["scenario_title"] for r in recs][0] == "social_engineering"
    assert recs[0]["reason"] == "concept_transfer_learning" and recs[-1]["reason"] == "new_concept"
    only = FakeDB(scenarios=[done], user_progress=[_prog(done["_id"], 0.9)])
    assert run(f(only, str(UID))) == []
    assert "phishing" in CYBERSECURITY_TAXONOMY


# ---------- personalization_staleness ----------

def stale(db):
    return run(PSD.compute_profile_staleness(db, str(UID)))


def test_staleness_paths():
    assert stale(object())["staleness"] == "db_users_unavailable"
    assert stale(FakeDB(users=[]))["staleness"] == "user_not_found"
    assert stale(FakeDB(users=[{"_id": UID, "ai_personalization": 5}]))["staleness"] == "invalid_structure"
    assert stale(FakeDB(users=[user_with()]))["staleness"] == "never_updated"
    assert stale(FakeDB(users=[user_with(last_updated="garbage")]))["staleness"] == "unparseable_timestamp"
    assert stale(FakeDB(users=[user_with(last_updated=12345)]))["staleness"] == "invalid_timestamp_type"


def test_staleness_levels():
    recent2 = events([0.5, 0.6], days_ago=1)
    cases = [
        (45, [], "very_stale", True),
        (20, [], "stale", True),
        (20, recent2, "stale", False),
        (10, [], "stale_no_signal", True),
        (10, recent2, "current", False),
        (1, [], "current", False),
    ]
    for age, evs, level, refresh in cases:
        ts = datetime.now(UTC) - timedelta(days=age)
        r = stale(FakeDB(users=[user_with(evs, last_updated=ts)]))
        assert (r["staleness"], r["should_refresh"]) == (level, refresh), (age, level)


def test_refresh_not_needed_and_penalty():
    ts = datetime.now(UTC)
    db = FakeDB(users=[user_with([], last_updated=ts)])
    assert run(PSD.trigger_personalization_refresh_if_stale(db, str(UID))) == {
        "refreshed": False, "reason": "profile_still_fresh"}
    r = PSD.apply_staleness_penalty(0.8, {"staleness": "stale"})
    assert r["penalized_confidence"] == 0.6 and r["penalty_applied"] == 0.25
    assert PSD.apply_staleness_penalty(0.8, {})["penalty_factor"] == 1.0
    assert PSD.apply_staleness_penalty(0.3, {"staleness": "never_updated"})["penalized_confidence"] == 0.2
    assert PSD.apply_staleness_penalty(0.9, {"staleness": "zzz"})["penalty_factor"] == 0.4
