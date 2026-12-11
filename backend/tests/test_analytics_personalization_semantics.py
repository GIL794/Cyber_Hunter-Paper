def test_analytics_no_data_returns_semantic_state(client, user_token):
    response = client.get(
        "/api/analytics/me/cold_start_semantics_2026",
        headers={"Authorization": f"Bearer {user_token}"},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["data_state"] == "insufficient_data"
    assert body["data_points"] == 0
    assert "dossier_provenance" in body
    assert body["dossier_provenance"]["decision_style"]["source"] == "default"
    assert "recommendation_trace" in body
    assert "reason_codes" in body["recommendation_trace"]
    assert "confidence" in body["recommendation_trace"]


def test_analytics_cold_start_uses_familiarity_prior_as_inferred(client, user_token):
    update_response = client.put(
        "/api/users/me",
        json={
            "familiarity_level": "beginner",
            "assessment_total_questions": 5,
            "assessment_correct_answers": 1,
            "assessment_answered_questions": 5,
            "assessment_responses": {
                "q1_phishing": "a",
                "q2_passwords": "a",
                "q3_social_engineering": "a",
                "q4_privacy": "a",
                "q5_network_security": "a",
            },
            "assessment_score": 20,
            "initial_assessment_score": 20,
        },
        headers={"Authorization": f"Bearer {user_token}"},
    )
    assert update_response.status_code == 200

    analytics_response = client.get(
        "/api/analytics/me/cold_start_semantics_2027",
        headers={"Authorization": f"Bearer {user_token}"},
    )

    assert analytics_response.status_code == 200
    body = analytics_response.json()
    assert body["data_state"] == "insufficient_data"
    assert body["data_points"] == 1
    assert body["cyber_detective_dossier"]["decision_style"] == "guided"
    assert body["dossier_provenance"]["decision_style"]["source"] == "inferred"
    assert body["recommendation_trace"]["policy_variant"] == "weighted_hysteresis_v1"