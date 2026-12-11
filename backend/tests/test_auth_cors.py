def test_login_preflight_allows_localhost_dev_ports(client):
    response = client.options(
        "/api/auth/login",
        headers={
            "Origin": "http://localhost:5174",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5174"



def test_auth_validation_does_not_echo_submitted_values(client):
    secret = "unique-test-secret-never-echo"
    response = client.post("/api/auth/register", json={
        "username": "x", "email": secret, "password": secret,
    })

    assert response.status_code == 422
    assert secret not in response.text
    errors = response.json()["detail"]["details"]["errors"]
    assert any(error["loc"] == ["body", "email"] for error in errors)
