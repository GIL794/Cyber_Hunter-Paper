from backend.config import Settings


def test_debug_is_off_by_default(monkeypatch):
    monkeypatch.delenv("DEBUG", raising=False)
    assert Settings.model_fields["DEBUG"].default is False


def test_docs_not_exposed_when_debug_off():
    from backend.app import app
    from backend.config import settings
    if not settings.DEBUG:
        assert app.docs_url is None and app.redoc_url is None
