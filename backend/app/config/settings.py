from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "RAAHI - Smart Travel Planner"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/raahi_db"
    SQLITE_FALLBACK_URL: str = "sqlite:///./raahi_dev.db"

    SECRET_KEY: str = "raahi-dev-secret-key-change-in-production-32chars"
    TOTP_ENCRYPTION_KEY: str = ""
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    CHALLENGE_TOKEN_EXPIRE_MINUTES: int = 10

    # India-only rollout configuration
    ALLOWED_COUNTRY_CODE: str = "IN"
    DEFAULT_LOCALE: str = "en-IN"
    DEFAULT_TIMEZONE: str = "Asia/Kolkata"
    DEFAULT_CURRENCY: str = "INR"
    ENFORCE_INDIA_ELIGIBILITY: bool = True

    # External integrations
    GEMINI_API_KEY: str = ""
    GOOGLE_MAPS_API_KEY: str = ""
    GOOGLE_CLIENT_ID: str = ""
    NOMINATIM_USER_AGENT: str = "RAAHI-SmartTripPlanner/1.0"
    ENABLE_PADDLEOCR: bool = True

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
