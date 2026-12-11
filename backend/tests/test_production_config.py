import pytest

from backend.auth.utils import create_access_token, verify_token
from backend.config import Settings, settings

# These are synthetic test fixtures and are never deployed.
VALID = {
    "ENVIRONMENT": "staging",
    "SECRET_KEY": "test-fixture-current-key-" + "x" * 32,
    "MONGODB_URL": "mongodb://localhost:27017",
    "ALLOWED_ORIGINS": ["https://learn.example.test"],
    "DEBUG": False,
}


@pytest.mark.parametrize(("name", "value"), [
    ("SECRET_KEY", ""),
    ("SECRET_KEY", "short"),
    ("SECRET_KEY", "your-secret-key-change-in-production-min-32-chars"),
    ("MONGODB_URL", ""),
    ("ALLOWED_ORIGINS", []),
    ("ALLOWED_ORIGINS", ["http://learn.example.test"]),
    ("ALLOWED_ORIGINS", ["https://*"]),
    ("DEBUG", True),
])
def test_non_development_configuration_fails_closed(name, value):
    with pytest.raises(ValueError):
        Settings(_env_file=None, **{**VALID, name: value})


def test_unset_or_unknown_environment_is_production(monkeypatch):
    monkeypatch.delenv("ENVIRONMENT", raising=False)
    assert Settings(_env_file=None, **{key: value for key, value in VALID.items() if key != "ENVIRONMENT"}).ENVIRONMENT == "production"
    assert Settings(_env_file=None, **{**VALID, "ENVIRONMENT": "typo"}).ENVIRONMENT == "production"


def test_previous_key_verifies_but_current_key_signs(monkeypatch):
    old_key = "test-fixture-old-key-" + "a" * 32
    new_key = "test-fixture-new-key-" + "b" * 32
    monkeypatch.setattr(settings, "SECRET_KEY", old_key)
    original = create_access_token({"sub": "rotation"})
    monkeypatch.setattr(settings, "SECRET_KEY", new_key)
    monkeypatch.setattr(settings, "SECRET_KEY_PREVIOUS", [old_key])
    assert verify_token(original)["sub"] == "rotation"
    replacement = create_access_token({"sub": "rotation"})
    monkeypatch.setattr(settings, "SECRET_KEY_PREVIOUS", [])
    assert verify_token(original) is None
    assert verify_token(replacement)["sub"] == "rotation"
