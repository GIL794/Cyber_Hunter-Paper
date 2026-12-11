"""Ensure unit tests can import backend modules without requiring a live .env."""
import os

_DOTENV_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env")
if not os.environ.get("MONGODB_URL") and not os.path.exists(_DOTENV_PATH):
    os.environ.setdefault("MONGODB_URL", "mongodb://localhost:27017")
os.environ.setdefault("MONGODB_DB_NAME", "cyber_hunter_test")
