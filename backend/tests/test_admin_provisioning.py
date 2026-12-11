from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.routing import APIRoute

from backend.api.admin import router
from backend.config import settings

ADMIN_REQUESTS = {
    ("GET", "/kpi-report"): None,
    ("GET", "/stats"): None,
    ("GET", "/users"): None,
    ("GET", "/scenario-performance"): None,
    ("PATCH", "/users/{user_id}/role"): {"role": "user"},
    ("PATCH", "/users/{user_id}/policy-variant"): {"policy_variant": "control"},
}
ROUTES = sorted((method, route.path) for route in router.routes
                if isinstance(route, APIRoute) for method in route.methods)


def test_admin_route_matrix_matches_router():
    assert set(ROUTES) == set(ADMIN_REQUESTS)


@pytest.mark.parametrize(("method", "path"), ROUTES)
@pytest.mark.parametrize(("role", "expected"), [("anonymous", 401), ("user", 403), ("admin", 200)])
def test_admin_route_authorization_matrix(client, request, user_token, method, path, role, expected):
    user_headers = {"Authorization": f"Bearer {user_token}"}
    user_id = client.get("/api/users/me", headers=user_headers).json()["user_id"]
    token = request.getfixturevalue("admin_token") if role == "admin" else user_token
    headers = {"Authorization": f"Bearer {token}"} if role != "anonymous" else {}
    body = ADMIN_REQUESTS[(method, path)]
    response = client.request(method, "/api/admin" + path.format(user_id=user_id), json=body, headers=headers)
    assert response.status_code == expected, response.text


def test_concurrent_registrations_cannot_claim_legacy_admin_username(client, monkeypatch):
    username = "legacy-bootstrap-admin"
    monkeypatch.setattr(settings, "ADMIN_FIRST_USERNAME", username)

    def register(index):
        return client.post("/api/auth/register", json={
            "username": username, "email": f"legacy{index}@example.com", "password": "TestPassword123!",
        })

    with ThreadPoolExecutor(max_workers=2) as workers:
        results = list(workers.map(register, range(2)))
    assert sorted(result.status_code for result in results) == [201, 400]
    token = next(result.json()["access_token"] for result in results if result.status_code == 201)
    response = client.get("/api/users/me", headers={"Authorization": f"Bearer {token}"})
    assert response.json()["role"] == "user"
