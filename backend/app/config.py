from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_JWT_SECRET_BYTES = 32


class Settings(BaseSettings):
    database_url: str
    cors_origins: str = "http://localhost:3001"
    jwt_secret_key: str
    jwt_expire_minutes: int = 480
    login_rate_window_minutes: int = Field(15, gt=0)
    login_max_attempts_ip_user: int = Field(5, gt=0)
    login_max_attempts_ip: int = Field(20, gt=0)
    login_max_attempts_user: int = Field(50, gt=0)

    model_config = SettingsConfigDict(
        env_file="../.env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("jwt_secret_key")
    @classmethod
    def validate_jwt_secret_key(cls, value: str) -> str:
        secret = value.strip()
        secret_bytes = len(secret.encode("utf-8"))
        if secret_bytes < MIN_JWT_SECRET_BYTES:
            raise ValueError(
                f"JWT_SECRET_KEY must be at least {MIN_JWT_SECRET_BYTES} bytes "
                f"after trimming whitespace; got {secret_bytes} bytes. "
                "Generate one with `python -c \"import secrets; print(secrets.token_urlsafe(48))\"`."
            )
        return secret


settings = Settings()
