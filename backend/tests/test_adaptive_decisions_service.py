"""Unit tests for backend/services/adaptive_decisions.py using in-memory fake collections (no MongoDB needed)."""

from datetime import datetime, UTC, timedelta

import pytest
from bson import ObjectId

from backend.services.adaptive_decisions import AdaptiveDecisionTracker as T


def _match(doc, query):
    for key, cond in query.items():
        value = doc
        for part in key.split("."):
            value = value.get(part) if isinstance(value, dict) else None
        if isinstance(cond, dict):
            if "$gte" in cond and not (value is not None and value >= cond["$gte"]):
                return False
            if "$in" in cond and value not in cond["$in"]:
                return False
            if "$regex" in cond and cond["$regex"] not in str(value or ""):
                return False
        elif value != cond:
            return False
    return True


class _Cursor:
    def __init__(self, docs):
        self.docs = docs

    def sort(self, key, direction=1):
        self.docs = sorted(self.docs, key=lambda d: d.get(key), reverse=direction < 0)
        return self

    async def to_list(self, length=None):
        return list(self.docs)


class _Result:
    def __init__(self, inserted_id=None, matched_count=0):
        self.inserted_id = inserted_id
        self.matched_count = matched_count


class _Coll:
    def __init__(self, docs=None):
        self.docs = list(docs or [])

    async def insert_one(self, doc):
        doc = dict(doc)
        doc["_id"] = ObjectId()
        self.docs.append(doc)
        return _Result(inserted_id=doc["_id"])

    async def find_one(self, query, sort=None):
        found = [d for d in self.docs if _match(d, query)]
        if sort:
            key, direction = sort[0]
            found.sort(key=lambda d: d.get(key), reverse=direction < 0)
        return found[0] if found else None

    async def update_one(self, query, update):
        for d in self.docs:
            if _match(d, query):
                d.update(update["$set"])
                return _Result(matched_count=1)
        return _Result()

    def find(self, query):
        return _Cursor([d for d in self.docs if _match(d, query)])


class _DB:
    def __init__(self, decisions=None, statements=None):
        self.adaptive_decisions = _Coll(decisions)
        self.xapi_statements = _Coll(statements)


@pytest.mark.asyncio
async def test_record_decision_invalid_ids():
    out = await T.record_adaptive_decision(_DB(), "x", "y", "increase", 0.8, 5, "v1")
    assert out["status"] == "invalid_ids"


@pytest.mark.asyncio
async def test_record_decision_stores_pending_outcome():
    db = _DB()
    uid, sid = str(ObjectId()), str(ObjectId())
    out = await T.record_adaptive_decision(db, uid, sid, "increase", 0.8, 5, "weighted_hysteresis_v1")
    assert out["status"] == "recorded"
    doc = db.adaptive_decisions.docs[0]
    assert doc["status"] == "pending_outcome"
    assert doc["decision_id"] == out["decision_id"]
    assert doc["policy_variant"] == "weighted_hysteresis_v1"


@pytest.mark.asyncio
async def test_correlate_invalid_ids_and_no_pending():
    assert (await T.correlate_decision_to_outcome(_DB(), "x", "y", 1.0))["status"] == "invalid_ids"
    out = await T.correlate_decision_to_outcome(_DB(), str(ObjectId()), str(ObjectId()), 1.0)
    assert out["status"] == "no_pending_decision"


@pytest.mark.asyncio
@pytest.mark.parametrize("delta,expected", [(10.0, "success"), (-10.0, "regressed"), (5.0, "neutral"), (-5.0, "neutral")])
async def test_correlate_classifies_outcome(delta, expected):
    db = _DB()
    uid, sid = str(ObjectId()), str(ObjectId())
    await T.record_adaptive_decision(db, uid, sid, "maintain", 0.5, 3, "v1")
    out = await T.correlate_decision_to_outcome(db, uid, sid, delta)
    assert out["status"] == "updated"
    assert out["outcome_status"] == expected
    assert db.adaptive_decisions.docs[0]["status"] == expected


@pytest.mark.asyncio
async def test_correlate_ignores_decisions_older_than_two_hours():
    db = _DB()
    uid, sid = ObjectId(), ObjectId()
    db.adaptive_decisions.docs.append({
        "decision_id": "old", "user_id": uid, "scenario_id": sid, "status": "pending_outcome",
        "timestamp": datetime.now(UTC) - timedelta(hours=3),
    })
    out = await T.correlate_decision_to_outcome(db, str(uid), str(sid), 20.0)
    assert out["status"] == "no_pending_decision"


@pytest.mark.asyncio
async def test_effectiveness_with_no_measured_decisions():
    out = await T.compute_decision_effectiveness(_DB())
    assert out == {
        "global_stats": {
            "total_decisions_measured": 0,
            "success_count": 0,
            "regression_count": 0,
            "global_effectiveness": 0.0,
            "by_decision_type": {},
        },
        "table": {},
    }


@pytest.mark.asyncio
async def test_effectiveness_by_decision_type():
    rows = [
        {"decision_type": "increase", "status": "success", "outcome_accuracy_delta": 10},
        {"decision_type": "increase", "status": "regressed", "outcome_accuracy_delta": -10},
        {"decision_type": "increase", "status": "success", "outcome_accuracy_delta": 12},
        {"decision_type": "maintain", "status": "neutral", "outcome_accuracy_delta": 0},
        {"decision_type": "decrease", "status": "pending_outcome"},  # not measured: excluded
    ]
    out = await T.compute_decision_effectiveness(_DB(decisions=rows))
    g = out["global_stats"]
    assert g["total_decisions_measured"] == 4
    assert g["success_count"] == 2
    assert g["regression_count"] == 1
    inc = g["by_decision_type"]["increase"]
    assert inc["sample_size"] == 3
    assert inc["success_rate"] == round(2 / 3, 3)
    assert inc["effectiveness_score"] == round(1 / 3, 3)
    assert out["table"]["maintain"]["effectiveness_score"] == 0


def _stmts(uid, sid, session, successes):
    base = datetime.now(UTC)
    return [
        {
            "actor": {"account": {"name": uid}},
            "object": {"id": f"https://x/scenarios/{sid}/c{i}"},
            "context": {"registration": session},
            "result": {"success": s},
            "timestamp": base + timedelta(seconds=i),
        }
        for i, s in enumerate(successes)
    ]


@pytest.mark.asyncio
async def test_velocity_needs_four_statements():
    db = _DB(statements=_stmts("u", "s", "sess", [True, False]))
    out = await T.compute_learning_velocity(db, "u", "s", "sess")
    assert out["trend"] == "insufficient_data"
    assert out["statement_count"] == 2


@pytest.mark.asyncio
async def test_velocity_improving_declining_and_stable():
    up = await T.compute_learning_velocity(_DB(statements=_stmts("u", "s", "a", [False, False, True, True, True, True])), "u", "s", "a")
    assert up["trend"] == "improving" and up["velocity"] > 0.15 and up["velocity_phase"] == "accelerating"
    down = await T.compute_learning_velocity(_DB(statements=_stmts("u", "s", "a", [True, True, True, False, False, False])), "u", "s", "a")
    assert down["trend"] == "declining" and down["velocity_phase"] == "fatigue"
    flat = await T.compute_learning_velocity(_DB(statements=_stmts("u", "s", "a", [True, False, True, False, True, False])), "u", "s", "a")
    assert flat["trend"] == "stable"


@pytest.mark.asyncio
async def test_velocity_only_counts_same_session():
    db = _DB(statements=_stmts("u", "s", "other", [True] * 6))
    out = await T.compute_learning_velocity(db, "u", "s", "mine")
    assert out["statement_count"] == 0
