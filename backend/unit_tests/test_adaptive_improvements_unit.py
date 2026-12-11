import asyncio
from datetime import datetime, UTC, timedelta

from backend.services.adaptive_decisions import AdaptiveDecisionTracker
from backend.services.confidence_scoring import AdvancedConfidenceScorer
from backend.services.hint_efficacy import HintTracker
from backend.services.personalization_staleness import PersonalizationStalenessDetector


class _InsertResult:
    def __init__(self, inserted_id: str = "mock_id"):
        self.inserted_id = inserted_id


class _UpdateResult:
    def __init__(self, matched_count: int = 1):
        self.matched_count = matched_count


class _Cursor:
    def __init__(self, payload):
        self.payload = payload

    async def to_list(self, _length):
        return self.payload


class _FakeCollection:
    def __init__(self, seed=None):
        self.seed = seed or []
        self.last_insert = None
        self.last_update = None

    async def insert_one(self, doc):
        self.last_insert = doc
        return _InsertResult()

    async def update_one(self, query, update):
        self.last_update = {"query": query, "update": update}
        return _UpdateResult()

    async def find_one(self, query, sort=None):
        if sort:
            return self.seed[-1] if self.seed else None
        for doc in self.seed:
            if all(doc.get(k) == v for k, v in query.items() if not isinstance(v, dict)):
                return doc
        return self.seed[0] if self.seed else None

    def find(self, _query):
        return _Cursor(self.seed)


class _FakeDB:
    def __init__(self):
        self.hint_events = _FakeCollection()
        self.adaptive_decisions = _FakeCollection()


def test_confidence_scoring_returns_expected_shape():
    result = AdvancedConfidenceScorer.compute_comprehensive_confidence(
        signal_count=10,
        signal_variance=0.12,
        signal_recency_hours=6,
        data_composition={"recent": 0.8, "moderate": 0.15, "aged": 0.05},
        decision_type="increase",
    )

    assert "final_confidence" in result
    assert "components" in result
    assert 0.2 <= result["final_confidence"] <= 0.95


def test_staleness_gracefully_handles_missing_users_collection():
    class _NoUsersDB:
        pass

    result = asyncio.run(
        PersonalizationStalenessDetector.compute_profile_staleness(_NoUsersDB(), "u1")
    )

    assert result["staleness"] == "db_users_unavailable"
    assert result["should_refresh"] is False


def test_staleness_penalty_contains_compatibility_fields():
    result = PersonalizationStalenessDetector.apply_staleness_penalty(
        base_confidence=0.8,
        staleness_info={"staleness": "very_stale"},
    )

    assert "penalty_applied" in result
    assert "penalty_factor" in result
    assert result["penalized_confidence"] <= 0.8


def test_hint_tracker_records_delivery_with_valid_ids():
    db = _FakeDB()
    user_id = "507f1f77bcf86cd799439011"
    scenario_id = "507f1f77bcf86cd799439012"

    result = asyncio.run(
        HintTracker.record_hint_delivered(
            db=db,
            user_id=user_id,
            scenario_id=scenario_id,
            chapter=1,
            hint_id="h-1",
            hint_type="coaching",
        )
    )

    assert result["status"] == "recorded"
    assert db.hint_events.last_insert is not None


def test_hint_tracker_post_attempt_updates_efficacy():
    seed = [
        {
            "hint_id": "h-1",
            "delivered_at": datetime.now(UTC) - timedelta(seconds=20),
            "efficacy": None,
        }
    ]
    db = _FakeDB()
    db.hint_events = _FakeCollection(seed=seed)

    result = asyncio.run(
        HintTracker.record_post_hint_attempt(
            db=db,
            hint_id="h-1",
            was_correct=True,
            latency_seconds=30,
        )
    )

    assert result["status"] == "updated"
    assert result["efficacy"] == "effective"


def test_adaptive_decision_tracker_records_and_correlates():
    user_id = "507f1f77bcf86cd799439011"
    scenario_id = "507f1f77bcf86cd799439012"

    db = _FakeDB()
    decision_seed = [
        {
            "decision_id": "d-1",
            "user_id": user_id,
            "scenario_id": scenario_id,
            "status": "pending_outcome",
            "timestamp": datetime.now(UTC),
        }
    ]
    db.adaptive_decisions = _FakeCollection(seed=decision_seed)

    recorded = asyncio.run(
        AdaptiveDecisionTracker.record_adaptive_decision(
            db=db,
            user_id=user_id,
            scenario_id=scenario_id,
            decision_type="increase",
            prior_accuracy=0.62,
            prior_signal_count=8,
            policy_variant="weighted_hysteresis_v1",
        )
    )
    assert recorded["status"] == "recorded"

    correlated = asyncio.run(
        AdaptiveDecisionTracker.correlate_decision_to_outcome(
            db=db,
            user_id=user_id,
            scenario_id=scenario_id,
            assessment_score_delta=7.0,
        )
    )
    assert correlated["status"] in {"updated", "no_pending_decision"}
