def test_onboarding_stats_persisted_without_defaulting(client, user_token):
    payload = {
        "onboarding_completed": True,
        "familiarity_level": "intermediate",
        "assessment_score": 80,
        "initial_assessment_score": 80,
        "assessment_total_questions": 5,
        "assessment_correct_answers": 4,
        "assessment_answered_questions": 5,
        "assessment_responses": {
            "q1_phishing": "a",
            "q2_passwords": "b",
            "q3_social_engineering": "c",
            "q4_privacy": "b",
            "q5_network_security": "b",
        },
        "display_name": "zero_day",
        "selected_avatar_preset": "security_ninja",
    }

    update_res = client.put(
        "/api/users/me",
        json=payload,
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert update_res.status_code == 200

    me_res = client.get("/api/users/me", headers={"Authorization": f"Bearer {user_token}"})
    assert me_res.status_code == 200
    profile = me_res.json()["profile"]

    assert profile["familiarity_level"] == "intermediate"
    assert profile["assessment_score"] == 80
    assert profile["initial_assessment_score"] == 80
    assert profile["assessment_total_questions"] == 5
    assert profile["assessment_correct_answers"] == 4
    assert profile["assessment_answered_questions"] == 5
    assert profile["assessment_responses"]["q3_social_engineering"] == "c"
    assert profile["display_name"] == "zero_day"
    assert profile["selected_avatar_preset"] == "security_ninja"
    assert profile["onboarding_completed"] is True


def test_onboarding_rejects_inconsistent_assessment_payload(client, user_token):
    invalid_payload = {
        "onboarding_completed": True,
        "familiarity_level": "beginner",
        "assessment_score": 80,
        "assessment_total_questions": 5,
        "assessment_correct_answers": 6,
        "assessment_answered_questions": 5,
        "assessment_responses": {
            "q1_phishing": "a",
            "q2_passwords": "a",
            "q3_social_engineering": "a",
            "q4_privacy": "a",
            "q5_network_security": "a",
        },
        "display_name": "agent_invalid",
        "selected_avatar_preset": "cyber_guardian",
    }

    update_res = client.put(
        "/api/users/me",
        json=invalid_payload,
        headers={"Authorization": f"Bearer {user_token}"},
    )

    assert update_res.status_code == 422
    detail = update_res.json().get("detail")
    assert detail is not None
