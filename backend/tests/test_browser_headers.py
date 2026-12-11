from fastapi import Request
import pytest

from backend import app as app_module
from backend.config import settings


def test_api_security_headers(client):
    response = client.get("/health")
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    policy = response.headers["Content-Security-Policy"]
    assert "frame-ancestors 'none'" in policy
    assert "'unsafe-inline'" not in policy and "'unsafe-eval'" not in policy


def test_denied_preflight_and_validation_error_omit_origin(client):
    headers = {"Origin": "https://untrusted.example", "Access-Control-Request-Method": "POST"}
    assert "access-control-allow-origin" not in client.options("/api/auth/login", headers=headers).headers
    assert "access-control-allow-origin" not in client.post("/api/auth/login", headers=headers, json={}).headers


@pytest.mark.asyncio
async def test_production_exception_does_not_echo_debug_details(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "DEBUG", True)
    monkeypatch.setattr(settings, "ALLOWED_ORIGINS", ["https://learn.example.test"])

    async def response(origin):
        request = Request({"type": "http", "headers": [(b"origin", origin.encode())]})
        return await app_module.general_exception_handler(request, RuntimeError("private-marker"))

    allowed = await response("https://learn.example.test")
    assert b"private-marker" not in allowed.body
    assert allowed.headers["access-control-allow-origin"] == "https://learn.example.test"
    assert "max-age=" in allowed.headers["strict-transport-security"]
    denied = await response("https://untrusted.example")
    assert "access-control-allow-origin" not in denied.headers
