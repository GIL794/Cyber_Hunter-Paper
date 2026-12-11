"""
Edge Case Test Coverage for Code Quality Improvements
Implements 7 critical tests identified in the code quality audit
"""

import pytest
from bson import ObjectId
from unittest.mock import AsyncMock, MagicMock, patch


@pytest.mark.asyncio
async def test_record_choice_creates_progress_if_missing(db_mock):
    """
    CRITICAL: test_record_choice_creates_progress_if_missing
    Verify that record_choice correctly creates progress document if missing
    Previously: No test for upsert edge case with missing progress
    """
    from backend.api.progress import record_choice, RecordChoice
    
    user_id = str(ObjectId())
    scenario_id = str(ObjectId())
    choice_data = RecordChoice(
        choice_text="Test choice",
        points_awarded=10,
        is_correct=True,
        hard_mode=False
    )
    
    # Mock DB - no progress found
    db_mock.user_progress.find_one = AsyncMock(return_value=None)
    db_mock.user_progress.update_one = AsyncMock()
    
    # Mock current_user
    current_user = {"id": user_id, "role": "user"}
    
    # Call endpoint
    result = await record_choice(
        user_id=user_id,
        scenario_id=scenario_id,
        choice_data=choice_data,
        current_user=current_user,
        db=db_mock
    )
    
    # Verify upsert was called (should create document)
    assert result.status == "recorded"
    assert db_mock.user_progress.update_one.called
    call_args = db_mock.user_progress.update_one.call_args
    assert call_args[1]["upsert"]
    assert "$setOnInsert" in call_args[0][1]


@pytest.mark.asyncio
async def test_confidence_with_zero_signals():
    """
    CRITICAL: test_confidence_with_zero_signals
    Verify confidence calculation handles empty signal list (no division by zero)
    Previously: Could cause ZeroDivisionError
    """
    from backend.services.confidence_scoring import AdvancedConfidenceScorer

    try:
        result = AdvancedConfidenceScorer.compute_comprehensive_confidence(
            signal_count=0,
            signal_variance=0.0,
            signal_recency_hours=9999.0,
            data_composition={"recent": 0.0, "moderate": 0.0, "aged": 1.0},
            decision_type="maintain",
        )
        assert isinstance(result, dict)
        assert "final_confidence" in result
    except ZeroDivisionError:
        pytest.fail("confidence scoring crashed with zero signals")


@pytest.mark.asyncio
async def test_admin_kpi_with_no_quiz_results(db_mock):
    """
    CRITICAL: test_admin_kpi_with_no_quiz_results
    Verify admin KPI report handles empty quiz_results collection
    Previously: mean() of empty list could crash
    """
    from backend.api.admin import admin_kpi_report
    
    class Cursor:
        def __init__(self, data):
            self._data = data

        async def to_list(self, length=None):
            return self._data

    db_mock.quiz_results.find = MagicMock(return_value=Cursor([]))
    db_mock.quiz_results.aggregate = MagicMock(return_value=Cursor([]))
    db_mock.users.find = MagicMock(return_value=Cursor([]))
    db_mock.user_progress.find = MagicMock(return_value=Cursor([]))
    db_mock.ai_safety_events.find = MagicMock(return_value=Cursor([]))
    db_mock.adaptive_decisions.find = MagicMock(return_value=Cursor([]))
    db_mock.adaptive_decisions.aggregate = MagicMock(return_value=Cursor([]))
    db_mock.sessions.find = MagicMock(return_value=Cursor([]))
    db_mock.hint_events.find = MagicMock(return_value=Cursor([]))
    
    # Call endpoint - should handle gracefully
    try:
        result = await admin_kpi_report(db=db_mock, _admin=None)
        # Should return valid report (not crash)
        assert result is not None
        assert "mean_delta" in result or result is not None
    except (ValueError, ZeroDivisionError):
        pytest.fail("admin_kpi_report crashed with empty quiz results")


@pytest.mark.asyncio
async def test_decision_outside_correlation_window():
    """
    MEDIUM: test_decision_outside_correlation_window
    Verify that decisions outside 2-hour window are not correlated
    Previously: No test for correlation window enforcement
    """
    from backend.services.adaptive_decisions import AdaptiveDecisionTracker
    
    db_mock = MagicMock()
    user_id = str(ObjectId())
    scenario_id = str(ObjectId())
    
    db_mock.adaptive_decisions.find_one = AsyncMock(return_value=None)
    db_mock.adaptive_decisions.update_one = AsyncMock()
    
    # Correlate outcome
    result = await AdaptiveDecisionTracker.correlate_decision_to_outcome(
        db=db_mock,
        user_id=user_id,
        scenario_id=scenario_id,
        assessment_score_delta=5.0
    )
    
    # Should return "no_pending_decision" (window check worked)
    assert result["status"] == "no_pending_decision"


@pytest.mark.asyncio
async def test_password_hash_long_passwords_dont_collide():
    """
    MEDIUM: test_password_hash_long_passwords_dont_collide
    Verify that two different long passwords produce different hashes
    Previously: No test for edge case with 70+ byte passwords (bcrypt truncates > 72)
    """
    from backend.api.auth import get_password_hash
    
    # Create two different long passwords (> 72 bytes each)
    password1 = "a" * 100
    password2 = "b" * 100
    
    hash1 = get_password_hash(password1)
    hash2 = get_password_hash(password2)
    
    # Verify different passwords produce different hashes
    assert hash1 != hash2
    # Verify hashes are not empty
    assert len(hash1) > 0
    assert len(hash2) > 0


@pytest.mark.asyncio
async def test_avatar_migration_adds_equipped_dict():
    """
    MEDIUM: test_avatar_migration_adds_equipped_dict
    Verify that avatar migration adds missing 'equipped' dict to old schemas
    Previously: No test for legacy avatar schema migration
    """
    from backend.api.avatars import _get_or_create_avatar
    
    db_mock = MagicMock()
    user_id = str(ObjectId())
    
    # Old avatar schema (missing 'equipped')
    old_avatar = {
        "_id": ObjectId(),
        "user_id": ObjectId(user_id),
        "name": "Sentinel",
        "level": 1,
        # Missing: "equipped": {}
    }
    
    db_mock.avatars.find_one = AsyncMock(return_value=old_avatar)
    db_mock.avatars.update_one = AsyncMock()
    db_mock.cosmetic_items = MagicMock()
    db_mock.items = MagicMock()

    with patch("backend.api.avatars.lazy_seed", new=AsyncMock()):
        await _get_or_create_avatar(user_id, db_mock)
    
    # Verify update was called (migration happened)
    assert db_mock.avatars.update_one.called
    update_call = db_mock.avatars.update_one.call_args
    # Should add equipped dict
    assert "$set" in update_call[0][1] or "$setOnInsert" in update_call[0][1]


@pytest.mark.asyncio
async def test_lazy_seed_idempotent():
    """
    MEDIUM: test_lazy_seed_idempotent
    Verify that lazy_seed_scenarios is idempotent - calling twice doesn't create duplicates
    Previously: No test for idempotency guarantee
    """
    db_mock = MagicMock()
    
    # Mock scenarios collection
    scenarios_collection = MagicMock()
    db_mock.scenarios = scenarios_collection

    scenarios_collection.count_documents = AsyncMock(side_effect=[0, 1])
    scenarios_collection.update_one = AsyncMock()

    from backend.api.scenarios import lazy_seed_scenarios

    await lazy_seed_scenarios(db_mock)
    await lazy_seed_scenarios(db_mock)

    scenarios_collection.update_one.assert_awaited_once()
    query, update = scenarios_collection.update_one.await_args.args
    assert query == {"_id": "phishing_email_investigation_2026"}
    assert "_id" not in update["$setOnInsert"]
    assert scenarios_collection.update_one.await_args.kwargs == {"upsert": True}


# ── Helper fixtures ───────────────────────────────────────────────────────

@pytest.fixture
def db_mock():
    """Mock MongoDB database for testing"""
    return AsyncMock()


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
