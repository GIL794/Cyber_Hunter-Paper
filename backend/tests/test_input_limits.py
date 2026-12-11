from pymongo import MongoClient

from backend.auth.utils import get_password_hash
from backend.config import settings


def test_registration_rejects_password_over_bcrypt_byte_limit(client):
    response = client.post("/api/auth/register", json={
        "username": "long-password", "email": "long-password@example.com", "password": "é" * 37,
    })
    assert response.status_code == 422
    assert "72 UTF-8 bytes" in response.text


def test_legacy_truncated_password_still_logs_in(client):
    password = "a" * 73
    with MongoClient(settings.MONGODB_URL) as mongo:
        db = mongo[settings.MONGODB_DB_NAME]
        db.users.insert_one({
            "username": "legacy-password", "email": "legacy-password@example.com",
            "password": get_password_hash(password), "role": "user", "is_active": True,
        })
    response = client.post("/api/auth/login", json={"username": "legacy-password", "password": password})
    assert response.status_code == 200


def test_request_body_size_is_limited(client):
    response = client.post("/api/auth/login", content=b"x" * (1024 * 1024 + 1))
    assert response.status_code == 413
