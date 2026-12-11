from datetime import timedelta

from backend.auth.utils import create_access_token, verify_token

ORIGIN = {"Origin": "http://localhost:5173"}
PASSWORD = "TestPassword123!"


def register(client, username):
    response = client.post("/api/auth/register", json={
        "username": username, "email": f"{username}@example.com", "password": PASSWORD,
    })
    assert response.status_code == 201
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_refresh_requires_cookie_and_rejects_cross_origin(client):
    bearer = register(client, "cookie-refresh")
    cookie = client.cookies.get("refresh_token")
    assert cookie
    client.cookies.clear()
    assert client.post("/api/auth/refresh", headers={**bearer, **ORIGIN}).status_code == 401
    assert client.post("/api/auth/refresh", headers={
        "Origin": "https://untrusted.example", "Cookie": f"refresh_token={cookie}",
    }).status_code == 403


def test_rotation_replay_revokes_both_access_tokens(client):
    old = register(client, "rotation-replay")
    old_cookie = client.cookies.get("refresh_token")
    response = client.post("/api/auth/refresh", headers=ORIGIN)
    assert response.status_code == 200
    new_cookie = client.cookies.get("refresh_token")
    assert new_cookie != old_cookie
    assert "HttpOnly" in response.headers["set-cookie"]
    assert "SameSite=strict" in response.headers["set-cookie"]
    new = {"Authorization": f"Bearer {response.json()['access_token']}"}
    assert client.get("/api/users/me", headers=new).status_code == 200
    client.cookies.clear()
    replay = client.post("/api/auth/refresh", headers={**ORIGIN, "Cookie": f"refresh_token={old_cookie}"})
    assert replay.status_code == 401
    for token in (old, new):
        assert client.get("/api/users/me", headers=token).status_code == 401


def test_expired_or_wrong_user_session_token_is_denied(client):
    bearer = register(client, "session-expiration")
    payload = verify_token(bearer["Authorization"].split()[1])
    expired = create_access_token(payload, expires_delta=timedelta(seconds=-1))
    wrong = create_access_token({**payload, "user_id": "507f1f77bcf86cd799439011"})
    for token in (expired, wrong):
        assert client.get("/api/users/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_logout_and_password_change_revoke_sessions(client):
    first = register(client, "session-revocation")
    assert client.post("/api/auth/logout", headers=ORIGIN).status_code == 204
    assert client.get("/api/users/me", headers=first).status_code == 401
    active = []
    for _ in range(2):
        login = client.post("/api/auth/login", json={"username": "session-revocation", "password": PASSWORD})
        assert login.status_code == 200
        active.append({"Authorization": f"Bearer {login.json()['access_token']}"})
    change = client.post("/api/auth/change-password", headers=active[0], json={
        "current_password": PASSWORD, "new_password": "AnotherPassword123!",
    })
    assert change.status_code == 204
    for token in active:
        assert client.get("/api/users/me", headers=token).status_code == 401
    assert client.post("/api/auth/refresh", headers=ORIGIN).status_code == 401
