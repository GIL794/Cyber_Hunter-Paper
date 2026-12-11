from datetime import datetime, UTC, timedelta
import asyncio
import re

from backend.services.adaptive_learning import AdaptiveLearningEngine


class _FakeCursor:
    def __init__(self, docs):
        self._docs = docs

    def sort(self, _field, direction):
        reverse = direction == -1
        self._docs = sorted(self._docs, key=lambda d: d.get("timestamp", datetime.now(UTC)), reverse=reverse)
        return self

    async def to_list(self, length=0):
        if length and length > 0:
            return self._docs[:length]
        return self._docs


class _FakeCollection:
    def __init__(self, docs=None):
        self.docs = docs or []
        self.store = {}

    def find(self, query):
        actor = query.get("actor.account.name")
        object_regex = (query.get("object.id") or {}).get("$regex", "")
        verbs = (query.get("verb.display.en-US") or {}).get("$in")

        def _matches(doc):
            if actor and doc.get("actor", {}).get("account", {}).get("name") != actor:
                return False
            if object_regex and not re.search(object_regex, doc.get("object", {}).get("id", "")):
                return False
            if verbs:
                verb = doc.get("verb", {}).get("display", {}).get("en-US")
                if verb not in verbs:
                    return False
            return True

        return _FakeCursor([doc for doc in self.docs if _matches(doc)])

    async def find_one(self, query):
        key = (query.get("user_id"), query.get("scenario_id"))
        return self.store.get(key)

    async def update_one(self, query, update, upsert=False):
        key = (query.get("user_id"), query.get("scenario_id"))
        current = self.store.get(key, {})
        current.update(update.get("$set", {}))
        self.store[key] = current


class _FakeDB:
    def __init__(self, xapi_docs):
        self.xapi_statements = _FakeCollection(xapi_docs)
        self.adaptive_recommendations = _FakeCollection([])


def test_difficulty_rationale_high_accuracy_increase():
    now = datetime.now(UTC)
    docs = [
        {
            "timestamp": now - timedelta(minutes=i),
            "actor": {"account": {"name": "u1"}},
            "object": {"id": "scenarios/s1/chapter/1"},
            "verb": {"display": {"en-US": "answered"}},
            "result": {"success": True, "score": {"scaled": 0.9, "raw": 90}},
        }
        for i in range(5)
    ]
    engine = AdaptiveLearningEngine(_FakeDB(docs))

    result = asyncio.run(engine.get_difficulty_recommendation_with_rationale("u1", "s1"))
    assert result["recommendation"] in {"increase", "maintain"}
    assert "reason_codes" in result
    assert result["confidence"] >= 0.45


def test_difficulty_recommendation_hysteresis_cooldown_blocks_flip():
    now = datetime.now(UTC)
    low_docs = [
        {
            "timestamp": now - timedelta(minutes=i),
            "actor": {"account": {"name": "u2"}},
            "object": {"id": "scenarios/s2/chapter/1"},
            "verb": {"display": {"en-US": "answered"}},
            "result": {"success": False, "score": {"scaled": 0.2, "raw": 20}},
        }
        for i in range(5)
    ]
    db = _FakeDB(low_docs)
    engine = AdaptiveLearningEngine(db)

    first = asyncio.run(engine.get_difficulty_recommendation_with_rationale("u2", "s2"))
    assert first["recommendation"] in {"decrease", "maintain"}

    high_docs = [
        {
            "timestamp": now + timedelta(minutes=i),
            "actor": {"account": {"name": "u2"}},
            "object": {"id": "scenarios/s2/chapter/1"},
            "verb": {"display": {"en-US": "answered"}},
            "result": {"success": True, "score": {"scaled": 0.95, "raw": 95}},
        }
        for i in range(5)
    ]
    db.xapi_statements.docs = high_docs

    second = asyncio.run(engine.get_difficulty_recommendation_with_rationale("u2", "s2"))
    assert second["recommendation"] == "maintain"
    assert any(code in second["reason_codes"] for code in ["cooldown_active", "hysteresis_guard", "performance_band_stable"])


def test_hint_recommendation_returns_reason_codes():
    now = datetime.now(UTC)
    docs = [
        {
            "timestamp": now - timedelta(minutes=1),
            "actor": {"account": {"name": "u3"}},
            "object": {"id": "scenarios/s3/chapter/2"},
            "verb": {"display": {"en-US": "requested-hint"}},
            "result": {},
        },
        {
            "timestamp": now - timedelta(minutes=2),
            "actor": {"account": {"name": "u3"}},
            "object": {"id": "scenarios/s3/chapter/2"},
            "verb": {"display": {"en-US": "answered"}},
            "result": {"success": False, "response": "wrong_opt"},
        },
        {
            "timestamp": now - timedelta(minutes=3),
            "actor": {"account": {"name": "u3"}},
            "object": {"id": "scenarios/s3/chapter/2"},
            "verb": {"display": {"en-US": "answered"}},
            "result": {"success": False, "response": "wrong_opt"},
        },
    ]
    engine = AdaptiveLearningEngine(_FakeDB(docs))

    result = asyncio.run(engine.get_hint_recommendation("u3", "s3", 2))
    assert result["hint_level"] in {"medium", "high", "critical"}
    assert len(result["reason_codes"]) >= 1
    assert "supporting_metrics" in result


def _answers(user, scenario, success, scaled, start, n=6):
    return [
        {
            "timestamp": start + timedelta(minutes=i),
            "actor": {"account": {"name": user}},
            "object": {"id": f"scenarios/{scenario}/chapter/1"},
            "verb": {"display": {"en-US": "answered"}},
            "result": {"success": success, "score": {"scaled": scaled, "raw": scaled * 100}},
        }
        for i in range(n)
    ]


def test_cooldown_is_measured_from_last_change_not_last_evaluation():
    """Regression: repeated evaluations must not keep resetting the cooldown clock."""
    now = datetime.now(UTC)
    db = _FakeDB(_answers("u9", "s9", True, 0.5, now - timedelta(hours=20)))
    engine = AdaptiveLearningEngine(db)
    asyncio.run(engine.get_difficulty_recommendation_with_rationale("u9", "s9"))
    key = ("u9", "s9")
    # The stored recommendation changed 10 h ago (cooldown is 8 h) and was last evaluated just now.
    db.adaptive_recommendations.store[key]["recommendation"] = "maintain"
    db.adaptive_recommendations.store[key]["last_changed_at"] = now - timedelta(hours=10)
    db.adaptive_recommendations.store[key]["last_evaluated_at"] = now - timedelta(minutes=1)
    db.xapi_statements.docs = _answers("u9", "s9", True, 0.97, now - timedelta(minutes=10))
    result = asyncio.run(engine.get_difficulty_recommendation_with_rationale("u9", "s9"))
    assert result["recommendation"] == "increase"
    assert "cooldown_active" not in result["reason_codes"]


def test_unchanged_recommendation_keeps_last_changed_timestamp():
    now = datetime.now(UTC)
    db = _FakeDB(_answers("u10", "s10", True, 0.5, now - timedelta(minutes=10)))
    engine = AdaptiveLearningEngine(db)
    asyncio.run(engine.get_difficulty_recommendation_with_rationale("u10", "s10"))
    key = ("u10", "s10")
    stamp = now - timedelta(hours=3)
    db.adaptive_recommendations.store[key]["last_changed_at"] = stamp
    first_rec = db.adaptive_recommendations.store[key]["recommendation"]
    asyncio.run(engine.get_difficulty_recommendation_with_rationale("u10", "s10"))
    assert db.adaptive_recommendations.store[key]["recommendation"] == first_rec
    assert db.adaptive_recommendations.store[key]["last_changed_at"] == stamp


def test_recommendation_change_blocked_within_cooldown_of_real_change():
    now = datetime.now(UTC)
    db = _FakeDB(_answers("u11", "s11", True, 0.5, now - timedelta(minutes=10)))
    engine = AdaptiveLearningEngine(db)
    asyncio.run(engine.get_difficulty_recommendation_with_rationale("u11", "s11"))
    key = ("u11", "s11")
    db.adaptive_recommendations.store[key]["recommendation"] = "maintain"
    db.adaptive_recommendations.store[key]["last_changed_at"] = now - timedelta(hours=1)
    db.xapi_statements.docs = _answers("u11", "s11", True, 0.97, now - timedelta(minutes=5))
    result = asyncio.run(engine.get_difficulty_recommendation_with_rationale("u11", "s11"))
    assert result["recommendation"] == "maintain"
    assert "cooldown_active" in result["reason_codes"]
