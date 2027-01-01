from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_JWT_SECRET_BYTES = 32


class Settings(BaseSettings):
    database_url: str
    cors_origins: str = "http://localhost:3001"
    enable_api_docs: bool = False
    jwt_secret_key: str
    jwt_expire_minutes: int = 480
    login_rate_window_minutes: int = Field(15, gt=0)
    login_max_attempts_ip_user: int = Field(5, gt=0)
    login_max_attempts_ip: int = Field(20, gt=0)
    login_max_attempts_user: int = Field(50, gt=0)
    db_pool_size: int = 10
    db_max_overflow: int = 20
    db_pool_timeout: int = 10
    db_pool_recycle: int = 1800
    db_statement_timeout_ms: int = 15000
    log_level: str = "INFO"
    log_format: str = "json"

    model_config = SettingsConfigDict(
        env_file="../.env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @field_validator("cors_origins")
    @classmethod
    def validate_cors_origins(cls, value: str) -> str:
        origins = [o.strip().rstrip("/") for o in value.split(",") if o.strip()]
        for origin in origins:
            if origin == "*" or not origin.startswith(("http://", "https://")):
                raise ValueError(f"Invalid CORS origin: {origin}")
        return ",".join(origins)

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
