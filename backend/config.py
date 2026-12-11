"""
Application Configuration
Environment-based configuration using pydantic settings
"""

from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import PositiveInt, field_validator, model_validator
from typing import List, Literal, Optional, Union
import logging
from pathlib import Path
from urllib.parse import urlsplit

from backend.utils.log_redaction import install_redaction

install_redaction()

DEVELOPMENT_SECRET = "your-secret-key-change-in-production-min-32-chars"  # nosec B105

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).parent.parent / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="allow",
        hide_input_in_errors=True
    )
    """Application settings"""
    
    # Application
    APP_NAME: str = "Cyber-Hunter API"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "production"
    DEBUG: bool = False  # secure default: set DEBUG=true in your local .env to enable /docs and auto-reload
    # Needed inside containers; bind to 127.0.0.1 locally via HOST env var
    HOST: str = "0.0.0.0"  # nosec B104
    PORT: int = 8000
    
    # Security
    SECRET_KEY: str = DEVELOPMENT_SECRET
    SECRET_KEY_PREVIOUS: list[str] = []
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    
    TUTOR_RETENTION_DAYS: PositiveInt = 30
    XAPI_RETENTION_DAYS: PositiveInt = 90
    MAX_REQUEST_BODY_BYTES: PositiveInt = 1024 * 1024
    RATE_LIMIT_BACKEND: Literal["mongo", "memory"] = "mongo"
    RATE_LIMIT_MEMORY_BUCKETS: PositiveInt = 10000
    AUTH_IP_LIMIT: PositiveInt = 25
    LOCAL_LOAD_TEST_REGISTER_IP_LIMIT: PositiveInt | None = None
    AUTH_LOGIN_ACCOUNT_LIMIT: PositiveInt = 5
    AUTH_REGISTER_ACCOUNT_LIMIT: PositiveInt = 3
    WRITE_IP_LIMIT: PositiveInt = 180
    WRITE_ACCOUNT_LIMIT: PositiveInt = 90
    AI_IP_LIMIT: PositiveInt = 30
    AI_ACCOUNT_LIMIT: PositiveInt = 10
    AI_DAILY_ACCOUNT_LIMIT: PositiveInt = 50
    AI_DAILY_GLOBAL_LIMIT: PositiveInt = 1000
    AI_CONCURRENT_REQUESTS: PositiveInt = 4
    AI_WAITING_REQUESTS: PositiveInt = 8
    AI_REQUEST_TIMEOUT_SECONDS: PositiveInt = 20

    # CORS
    ALLOWED_ORIGINS: List[str] = []

    # MongoDB
    MONGODB_URL: str = ""  # Required: set Atlas connection string in root .env
    MONGODB_DB_NAME: str = "cyber_hunter"
    MONGODB_MAX_POOL_SIZE: int = 25
    MONGODB_MIN_POOL_SIZE: int = 1
    
    # Vector search
    VECTOR_EMBEDDING_DIMENSIONS: int = 384
    VECTOR_MEMORY_COLLECTION: str = "game_memory"
    ATLAS_VECTOR_INDEX_NAME: str = "vector_index"
    
    # AI Providers
    AI_PROVIDER: str = "openrouter"  # openai, groq, openrouter, google
    OPENAI_API_KEY: Optional[str] = None
    GROQ_API_KEY: Optional[str] = None
    # Personalisation engine key
    OPENROUTER_API_KEY: Optional[str] = None
    # CyberPal / Sentinel companion key
    OPENROUTER_API_KEY_CYBERPAL: Optional[str] = None
    # Google AI Studio (Gemini) — used for Tier 3 companion responses
    GOOGLE_AI_API_KEY: Optional[str] = None
    OPENAI_MODEL_COMPANION: str = "openrouter/mistralai/mistral-7b-instruct:free"
    OPENAI_MODEL_SCENARIO: str = "openrouter/mistralai/mistral-7b-instruct:free"
    
    # Logging
    LOG_LEVEL: str = "INFO"

    # Deprecated. Retained only to warn operators with older configuration.
    ADMIN_FIRST_USERNAME: Optional[str] = None
    
    @field_validator('DEBUG', mode='before')
    @classmethod
    def parse_debug(cls, v: Union[bool, str, int]) -> bool:
        """Parse DEBUG from various input types"""
        if isinstance(v, bool):
            return v
        if isinstance(v, str):
            # Handle string values like "true", "false", "1", "0", etc.
            v_lower = v.lower().strip()
            if v_lower in ("true", "1", "yes", "on"):
                return True
            elif v_lower in ("false", "0", "no", "off", ""):
                return False
            # If it's not a boolean string, default to False
            return False
        if isinstance(v, int):
            return bool(v)
        return False
    
    @model_validator(mode="after")
    def validate_startup(self):
        if self.ENVIRONMENT not in {"development", "production", "staging", "test"}:
            self.ENVIRONMENT = "production"

        problems = []
        if not self.MONGODB_URL.strip():
            problems.append("MONGODB_URL must be set")
        if self.ENVIRONMENT == "development":
            if "ALLOWED_ORIGINS" not in self.model_fields_set:
                self.ALLOWED_ORIGINS = [
                    "http://localhost:3000", "http://localhost:5173",
                    "http://127.0.0.1:3000", "http://127.0.0.1:5173",
                ]
        else:
            if any(key == DEVELOPMENT_SECRET or len(key.strip()) < 32
                   for key in (self.SECRET_KEY, *self.SECRET_KEY_PREVIOUS)):
                problems.append("Signing keys must be explicitly configured with at least 32 characters")
            if self.DEBUG:
                problems.append("DEBUG must be false outside development")
            if not self.ALLOWED_ORIGINS or not all(_https_origin(origin) for origin in self.ALLOWED_ORIGINS):
                problems.append("ALLOWED_ORIGINS must contain explicit HTTPS origins")

        if problems:
            raise ValueError("; ".join(problems))
        if self.ADMIN_FIRST_USERNAME:
            logging.getLogger(__name__).warning("ADMIN_FIRST_USERNAME is ignored; use the admin management command.")
        return self


def _https_origin(origin: str) -> bool:
    try:
        parts = urlsplit(origin)
        port = parts.port
    except ValueError:
        return False
    return bool(
        parts.scheme == "https" and parts.hostname and "*" not in origin
        and not any(char.isspace() for char in origin)
        and not any((parts.username, parts.password, parts.path, parts.query, parts.fragment))
        and (port is None or port > 0)
    )


settings = Settings()
