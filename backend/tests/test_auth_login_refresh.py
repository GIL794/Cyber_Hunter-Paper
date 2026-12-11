import pytest
def test_refresh_token_with_valid_refresh_cookie(client):
    register = client.post(
        "/api/auth/register",
        json={
            "username": "refresh_ok_user",
            "email": "refresh_ok_user@test.com",
            "password": "SecureP@ss123",
        },
    )
    assert register.status_code == 201
    assert register.json()["access_token"]

    refresh = client.post(
        "/api/auth/refresh",
        headers={"Origin": "http://localhost:5173"},
    )

    assert refresh.status_code == 200
    body = refresh.json()
    assert isinstance(body.get("access_token"), str)
    assert body["access_token"]
    assert body.get("token_type") == "bearer"


def test_login_accepts_trimmed_identifier_and_email(client):
    register = client.post(
        "/api/auth/register",
        json={
            "username": "trim_login_user",
            "email": "trim_login_user@test.com",
            "password": "SecureP@ss123",
        },
    )
    assert register.status_code == 201

    login_trimmed = client.post(
        "/api/auth/login",
        json={"username": "  trim_login_user  ", "password": "SecureP@ss123"},
    )
    assert login_trimmed.status_code == 200
    assert "access_token" in login_trimmed.json()

    login_email = client.post(
        "/api/auth/login",
        json={"username": "TRIM_LOGIN_USER@TEST.COM", "password": "SecureP@ss123"},
    )
    assert login_email.status_code == 200
    assert "access_token" in login_email.json()


@pytest.mark.filterwarnings("ignore::UserWarning")
def test_jwt_roundtrip_and_rejection_of_bad_tokens():
    """PyJWT migration: tokens round-trip, expired / tampered / wrong-algorithm tokens are rejected."""
    from datetime import timedelta
    import jwt as pyjwt
    from backend.auth.utils import create_access_token, verify_token, SECRET_KEY, ALGORITHM
    token = create_access_token({"sub": "alice", "user_id": "u1"})
    assert isinstance(token, str)
    payload = verify_token(token)
    assert payload["sub"] == "alice" and payload["user_id"] == "u1" and "exp" in payload
    assert verify_token(create_access_token({"sub": "alice"}, expires_delta=timedelta(seconds=-5))) is None
    assert verify_token(token[:-2] + ("AA" if not token.endswith("AA") else "BB")) is None
    assert verify_token(pyjwt.encode({"sub": "alice"}, SECRET_KEY, algorithm="HS512")) is None
    assert verify_token(pyjwt.encode({"sub": "alice"}, "another-secret-key-another-secret-key", algorithm=ALGORITHM)) is None
    assert verify_token("not-a-token") is None
