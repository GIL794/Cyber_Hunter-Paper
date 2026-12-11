"""Unit tests for backend/services/hint_efficacy.py using an in-memory fake collection (no MongoDB needed)."""

import pytest
from bson import ObjectId

from backend.services.hint_efficacy import HintTracker


class _Cursor:
    def __init__(self, docs):
        self._docs = docs

    async def to_list(self, length=None):
        return list(self._docs)


class _Result:
    def __init__(self, inserted_id=None, matched_count=0):
        self.inserted_id = inserted_id
        self.matched_count = matched_count


def _matches(doc, query):
    for key, cond in query.items():
        value = doc.get(key)
        if isinstance(cond, dict) and "$ne" in cond:
            if value == cond["$ne"]:
                return False
        elif value != cond:
            return False
    return True


class _Collection:
    def __init__(self):
        self.docs = []

    async def insert_one(self, doc):
        doc = dict(doc)
        doc["_id"] = ObjectId()
        self.docs.append(doc)
        return _Result(inserted_id=doc["_id"])

    async def find_one(self, query):
        return next((d for d in self.docs if _matches(d, query)), None)

    async def update_one(self, query, update):
        for d in self.docs:
            if _matches(d, query):
                d.update(update["$set"])
                return _Result(matched_count=1)
        return _Result(matched_count=0)

    def find(self, query):
        return _Cursor([d for d in self.docs if _matches(d, query)])


class _DB:
    def __init__(self):
        self.hint_events = _Collection()


def _event(user, efficacy, hint_type="coaching", latency=10.0):
    return {
        "user_id": user,
        "efficacy": efficacy,
        "hint_type": hint_type,
        "post_hint_latency_seconds": latency,
    }


@pytest.mark.asyncio
async def test_record_hint_delivered_rejects_invalid_ids():
    out = await HintTracker.record_hint_delivered(_DB(), "bad", "bad", 1, "h1", "coaching")
    assert out == {"status": "invalid_ids"}


@pytest.mark.asyncio
async def test_record_hint_delivered_stores_pending_event():
    db = _DB()
    uid, sid = str(ObjectId()), str(ObjectId())
    out = await HintTracker.record_hint_delivered(db, uid, sid, 2, "h1", "direct")
    assert out["status"] == "recorded"
    stored = db.hint_events.docs[0]
    assert stored["efficacy"] is None
    assert stored["chapter"] == 2
    assert stored["hint_type"] == "direct"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "correct,latency,expected",
    [(True, 30, "effective"), (False, 30, "ineffective"), (True, 120, "neutral"), (False, 500, "neutral")],
)
async def test_post_hint_attempt_classifies_efficacy(correct, latency, expected):
    db = _DB()
    await db.hint_events.insert_one({"hint_id": "h1", "efficacy": None})
    out = await HintTracker.record_post_hint_attempt(db, "h1", correct, latency)
    assert out["status"] == "updated"
    assert out["efficacy"] == expected
    assert db.hint_events.docs[0]["efficacy"] == expected


@pytest.mark.asyncio
async def test_post_hint_attempt_unknown_hint():
    out = await HintTracker.record_post_hint_attempt(_DB(), "missing", True, 5)
    assert out["status"] == "hint_not_found"


@pytest.mark.asyncio
async def test_statistics_invalid_user_and_no_data():
    db = _DB()
    assert (await HintTracker.get_hint_efficacy_statistics(db, "bad"))["recommendation"] == "unknown_user"
    empty = await HintTracker.get_hint_efficacy_statistics(db, str(ObjectId()))
    assert empty["efficacy_rate"] is None
    assert empty["total_hints"] == 0


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "effective,total,recommendation",
    [(7, 10, "use_proactively"), (5, 10, "use_moderately"), (4, 10, "use_sparingly_or_none")],
)
async def test_statistics_recommendation_thresholds(effective, total, recommendation):
    db = _DB()
    uid = ObjectId()
    for i in range(total):
        db.hint_events.docs.append(_event(uid, "effective" if i < effective else "ineffective", latency=20.0))
    out = await HintTracker.get_hint_efficacy_statistics(db, str(uid))
    assert out["recommendation"] == recommendation
    assert out["efficacy_rate"] == round(effective / total, 3)
    assert out["total_hints"] == total
    assert out["avg_latency_effective_seconds"] == 20.0


@pytest.mark.asyncio
async def test_statistics_filters_by_type_and_by_type_breakdown():
    db = _DB()
    uid = ObjectId()
    db.hint_events.docs += [_event(uid, "effective", "coaching"), _event(uid, "ineffective", "direct")]
    one = await HintTracker.get_hint_efficacy_statistics(db, str(uid), hint_type="coaching")
    assert one["total_hints"] == 1 and one["efficacy_rate"] == 1.0
    by_type = await HintTracker.get_hint_efficacy_by_type(db, str(uid))
    assert set(by_type) == {"coaching", "direct", "scaffolding", "metacognitive"}
    assert by_type["direct"]["efficacy_rate"] == 0.0
    assert by_type["scaffolding"]["efficacy_rate"] is None


@pytest.mark.asyncio
async def test_gate_with_no_data_fails():
    out = await HintTracker.compute_hint_accuracy_dynamics_gate(_DB())
    assert out["pass"] is False
    assert out["reason"] == "no_hint_data"


@pytest.mark.asyncio
async def test_gate_passes_when_second_half_improves():
    db = _DB()
    uid = ObjectId()
    for e in ["ineffective", "effective", "effective", "effective"]:
        db.hint_events.docs.append(_event(uid, e))
    out = await HintTracker.compute_hint_accuracy_dynamics_gate(db)
    assert out["pass"] is True
    assert out["users_improving"] == 1
    assert out["total_hints_measured"] == 4
    assert out["efficacy_distribution"]["high"] == 1


@pytest.mark.asyncio
async def test_gate_fails_when_second_half_declines_and_skips_small_users():
    db = _DB()
    a, b = ObjectId(), ObjectId()
    for e in ["effective", "effective", "ineffective", "ineffective"]:
        db.hint_events.docs.append(_event(a, e))
    db.hint_events.docs.append(_event(b, "effective"))  # under 4 events: ignored for the gate
    out = await HintTracker.compute_hint_accuracy_dynamics_gate(db)
    assert out["pass"] is False
    assert out["total_users_with_hints"] == 1
    assert out["users_improving"] == 0
