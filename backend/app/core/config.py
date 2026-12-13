from pathlib import Path
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


ALLOWED_CLASSES: tuple[str, ...] = ("5th", "6th", "7th", "8th", "9th", "10th")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Gyandeep Coaching Classes"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    DATABASE_URL: str = "sqlite:///./gyandeep.db"

    JWT_SECRET_KEY: str = "gyandeep-dev-secret-key-change-in-production-32chars"
    JWT_REFRESH_SECRET_KEY: str = "gyandeep-dev-refresh-secret-key-change-in-prod"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 525600
    REFRESH_TOKEN_EXPIRE_DAYS: int = 365

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    UPLOAD_DIR: str = "./uploads"
    MAX_PHOTO_SIZE_MB: int = 5
    MAX_NOTE_SIZE_MB: int = 20

    WHATSAPP_DEFAULT_COUNTRY_CODE: str = "91"
    WHATSAPP_CLOUD_API_ENABLED: bool = False
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WHATSAPP_BUSINESS_ACCOUNT_ID: str = ""
    WHATSAPP_TOKEN: str = ""
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_VERIFY_TOKEN: str = ""
    WHATSAPP_API_VERSION: str = "v21.0"

    @property
    def effective_whatsapp_token(self) -> str:
        return (self.WHATSAPP_TOKEN or self.WHATSAPP_ACCESS_TOKEN or "").strip()

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def upload_path(self) -> Path:
        path = Path(self.UPLOAD_DIR)
        path.mkdir(parents=True, exist_ok=True)
        (path / "photos").mkdir(parents=True, exist_ok=True)
        (path / "notes").mkdir(parents=True, exist_ok=True)
        return path

    @property
    def assets_path(self) -> Path:
        return Path(__file__).resolve().parent.parent / "assets"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
