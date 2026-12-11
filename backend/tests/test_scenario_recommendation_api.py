from backend.auth.utils import verify_token


def test_recommend_endpoint_returns_scenario_and_reason(user_token, client):
    payload = verify_token(user_token)
    assert payload is not None

    response = client.get(
        "/api/scenarios/recommend",
        headers={"Authorization": f"Bearer {user_token}"},
    )

    assert response.status_code == 200
    body = response.json()

    assert "scenario" in body
    assert isinstance(body["scenario"], dict)
    assert body["scenario"].get("scenario_id") or body["scenario"].get("_id")
    assert "reason" in body
    assert isinstance(body["reason"], str)
    assert body["reason"].strip() != ""
