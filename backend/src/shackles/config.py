"""Application settings loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Resolve .env relative to the project root (two levels up from src/shackles/config.py)
_PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
_ENV_FILE = _PROJECT_ROOT / ".env"


class Settings(BaseSettings):
    """Application settings loaded from environment and .env file."""

    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ---- Application ----
    app_name: str = "Shackles Symposium"
    environment: Literal["development", "staging", "production"] = "development"
    debug: bool = True
    active_year: int = 2026

    # ---- Database ----
    database_url: str = Field(
        default="postgresql+asyncpg://shackles:shackles_dev@localhost:5432/shackles",
        description="Async SQLAlchemy database URL (for Neon use ?ssl=require)",
    )
    database_echo: bool = False

    # ---- Auth ----
    secret_key: str = "dev-only-secret-key-change-me-in-production"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    jwt_issuer: str = "shackles-api"
    jwt_audience: str = "shackles-web"
    cookie_secure: bool | None = None
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None

    # ---- Keep-Alive (optional self-ping; prefer external monitor for Render free tier) ----
    keep_alive_enabled: bool = False
    keep_alive_url: str = ""
    keep_alive_interval_seconds: int = 600

    # ---- Storage ----
    storage_provider: Literal["local", "r2", "gcs", "s3", "azure"] = "local"
    storage_local_root: str = "storage"

    # ---- Cloudflare R2 (used when storage_provider="r2") ----
    r2_account_id: str | None = None
    r2_access_key_id: str | None = None
    r2_secret_access_key: str | None = None
    r2_bucket: str = "shackles"
    r2_public_url: str | None = None  # e.g. https://pub-xxx.r2.dev
    r2_public_base_url: str | None = None  # alias matching shackles-next .env

    @property
    def effective_r2_public_url(self) -> str | None:
        return self.r2_public_url or self.r2_public_base_url

    # ---- Email ----
    email_from: str = "Shackles <noreply@shackles.local>"
    smtp_from: str | None = None
    resend_api_key: str | None = None
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_secure: bool = False
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_pass: str | None = None

    @property
    def effective_email_from(self) -> str:
        return self.smtp_from or self.email_from

    @property
    def effective_smtp_password(self) -> str | None:
        return self.smtp_pass or self.smtp_password

    # ---- Public URLs ----
    public_app_url: str = "http://localhost:8000"
    public_domain: str = "shackles.local"
    frontend_url: str = "http://localhost:5173"

    # ---- Registration window (optional ISO 8601 overrides) ----
    registration_closes_at: str | None = None
    onspot_registration_opens_at: str | None = None

    # ---- AI / RAG ("Mickey") ----
    gemini_api_key: str | None = None
    gemini_chat_model: str = "gemini-2.5-flash"
    gemini_embed_model: str = "gemini-embedding-001"
    gemini_embedding_model: str = "gemini-embedding-001"
    gemini_decision_model: str = "gemini-decision-1"
    gemini_lite_model: str = "gemini-3.5-flash-lite"
    gemini_flash_model: str = "gemini-3.8-flash"
    rag_top_k: int = 8
    rag_min_similarity: float | None = None
    rag_knowledge_dir: str = ""
    chat_history_secret: str = "dev-only-chat-history-secret-change-me"

    # ---- Observability ----
    sentry_dsn: str | None = None

    @model_validator(mode="after")
    def _enforce_prod_safety(self) -> "Settings":
        if self.cookie_samesite == "none" and self.cookie_secure is False:
            raise ValueError("COOKIE_SECURE cannot be false when COOKIE_SAMESITE=none.")
        if self.environment in ("staging", "production"):
            if self.debug:
                raise ValueError("DEBUG must be false in staging/production.")
            if self.secret_key.startswith("dev-only-") or len(self.secret_key) < 32:
                raise ValueError(
                    "SECRET_KEY must be set to a strong (>=32 char) secret in staging/production."
                )
            if self.chat_history_secret.startswith("dev-only-") or len(self.chat_history_secret) < 16:
                raise ValueError(
                    "CHAT_HISTORY_SECRET must be set to a strong secret in staging/production."
                )
        return self

    @property
    def effective_cookie_secure(self) -> bool:
        if self.cookie_samesite == "none":
            return True
        if self.cookie_secure is not None:
            return self.cookie_secure
        return not self.is_development

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def is_development(self) -> bool:
        return self.environment == "development"


@lru_cache
def get_settings() -> Settings:
    """Return cached Settings instance (read .env once per process)."""
    return Settings()


settings = get_settings()
