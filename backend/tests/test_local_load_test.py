from collections import Counter

import httpx
import pytest
from starlette.requests import Request

from backend.config import settings
from backend.scripts.load_test import learner
from backend.services.rate_limits import auth_ip_limit


def request(client="127.0.0.1", host="127.0.0.1", headers=()):
    return Request({
        "type": "http", "scheme": "http", "path": "/api/auth/register",
        "server": (host, 8011), "client": (client, 1234), "headers": list(headers),
    })


def test_registration_override_is_off_by_default(monkeypatch):
    monkeypatch.setattr(settings, "LOCAL_LOAD_TEST_REGISTER_IP_LIMIT", None)
    assert auth_ip_limit(request(), "Registration") == settings.AUTH_IP_LIMIT
    assert settings.model_fields["AUTH_IP_LIMIT"].default == 25


@pytest.mark.parametrize(
    ("environment", "database", "uri", "client", "host", "headers", "action", "allowed"),
    [
        ("development", "cyber_hunter_load_test_fixture", "mongodb://localhost:27017", "127.0.0.1", "127.0.0.1", (), "Registration", True),
        ("production", "cyber_hunter_load_test_fixture", "mongodb://localhost:27017", "127.0.0.1", "127.0.0.1", (), "Registration", False),
        ("development", "ordinary_db", "mongodb://localhost:27017", "127.0.0.1", "127.0.0.1", (), "Registration", False),
        ("development", "cyber_hunter_load_test_fixture", "mongodb://remote.example:27017", "127.0.0.1", "127.0.0.1", (), "Registration", False),
        ("development", "cyber_hunter_load_test_fixture", "mongodb://localhost:27017", "192.0.2.10", "127.0.0.1", (), "Registration", False),
        ("development", "cyber_hunter_load_test_fixture", "mongodb://localhost:27017", "127.0.0.1", "remote.example", (), "Registration", False),
        ("development", "cyber_hunter_load_test_fixture", "mongodb://localhost:27017", "127.0.0.1", "127.0.0.1", ((b"x-forwarded-for", b"192.0.2.10"),), "Registration", False),
        ("development", "cyber_hunter_load_test_fixture", "mongodb://localhost:27017", "127.0.0.1", "127.0.0.1", (), "Login", False),
    ],
)
def test_override_requires_local_load_test_context(monkeypatch, environment, database, uri, client, host, headers, action, allowed):
    monkeypatch.setattr(settings, "ENVIRONMENT", environment)
    monkeypatch.setattr(settings, "MONGODB_DB_NAME", database)
    monkeypatch.setattr(settings, "MONGODB_URL", uri)
    monkeypatch.setattr(settings, "LOCAL_LOAD_TEST_REGISTER_IP_LIMIT", 100)
    assert auth_ip_limit(request(client, host, headers), action) == (100 if allowed else settings.AUTH_IP_LIMIT)


@pytest.mark.asyncio
@pytest.mark.parametrize(("registration", "read_status", "registered", "completed"), [
    (201, 200, 1, 1), (429, 200, 0, 0), (500, 200, 0, 0), (201, 503, 1, 0),
])
async def test_load_completion_requires_registration_and_every_read(registration, read_status, registered, completed):
    def route(req):
        if req.url.path == "/api/auth/register":
            return httpx.Response(registration, json={"access_token": "fixture-only"})
        assert req.method == "GET"
        assert req.headers["Authorization"] == "Bearer fixture-only"
        return httpx.Response(read_status)

    totals, errors = Counter(), []
    async with httpx.AsyncClient(transport=httpx.MockTransport(route)) as client:
        await learner(client, "http://127.0.0.1", [], [], errors, totals)
    assert totals["registered"] == registered
    assert totals["completed"] == completed
    assert bool(errors) == (not completed)
