
from datetime import datetime, UTC, timedelta


from backend.ai.personalisation import PersonalisationEngine


def test_identify_decision_style_profiles():
    engine = PersonalisationEngine()

    style_analytical = engine._identify_decision_style([
        {"status": "completed", "performance_metrics": {"accuracy_score": 0.9, "total_duration": 30}}
    ])
    assert style_analytical == "analytical"

    style_intuitive = engine._identify_decision_style([
        {"status": "completed", "performance_metrics": {"accuracy_score": 0.8, "total_duration": 10}}
    ])
    assert style_intuitive == "intuitive"

    style_impulsive = engine._identify_decision_style([
        {"status": "completed", "performance_metrics": {"accuracy_score": 0.5, "total_duration": 5}}
    ])
    assert style_impulsive == "impulsive"


def test_analyze_user_reactions_no_placeholders_and_attribution_fields():
    engine = PersonalisationEngine()
    now = datetime.now(UTC)
    progress_history = [
        {
            "status": "completed",
            "updated_at": now - timedelta(days=1),
            "created_at": now - timedelta(days=1),
            "scenario_type": "phishing",
            "hints_used": 0,
            "performance_metrics": {"accuracy_score": 0.88, "total_duration": 12},
            "scoring": {"final_score": 92},
            "decisions_made": [{"is_correct": True, "points_awarded": 20}],
            "evidence_collected": ["a", "b", "c"],
        },
        {
            "status": "completed",
            "updated_at": now - timedelta(days=2),
            "created_at": now - timedelta(days=2),
            "scenario_type": "network_security",
            "hints_used": 1,
            "performance_metrics": {"accuracy_score": 0.79, "total_duration": 16},
            "scoring": {"final_score": 81},
            "decisions_made": [{"is_correct": True, "points_awarded": 18}],
            "evidence_collected": ["x", "y"],
        },
        {
            "status": "completed",
            "updated_at": now - timedelta(days=3),
            "created_at": now - timedelta(days=3),
            "scenario_type": "phishing",
            "hints_used": 0,
            "performance_metrics": {"accuracy_score": 0.9, "total_duration": 14},
            "scoring": {"final_score": 89},
            "decisions_made": [{"is_correct": True, "points_awarded": 22}],
            "evidence_collected": ["h", "i", "j", "k"],
        },
    ]

    insights = engine.analyze_user_reactions(progress_history)

    assert insights["preferred_types"] != ["unknown"]
    assert insights["strength_areas"] != ["unknown"]
    assert isinstance(insights["improvement_areas"], list)
    assert len(insights["reason_codes"]) >= 1
    assert "confidence" in insights and insights["confidence"] > 0
    assert "signal_provenance" in insights
    assert "supporting_metrics" in insights
    assert "data_point_provenance" in insights and len(insights["data_point_provenance"]) >= 1


def test_cold_start_uses_onboarding_prior_reason_code():
    engine = PersonalisationEngine()
    insights = engine.analyze_user_reactions([], onboarding_profile={"familiarity_level": "beginner"})

    assert insights["data_state"] == "insufficient_data"
    assert "cold_start_prior" in insights["reason_codes"]
    assert insights["preferred_difficulty"] == "beginner"