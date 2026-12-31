from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    database_url: str = 'postgresql+psycopg://fleetflow:fleetflow@localhost:5432/fleetflow'
    jwt_secret_key: str
    jwt_algorithm: str = 'HS256'
    access_token_expire_minutes: int = 30
    cors_origins: str = 'http://localhost:5173,http://127.0.0.1:5173'
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')

@lru_cache
def get_settings():
    settings = Settings()
    if len(settings.jwt_secret_key) < 32:
        raise ValueError('JWT_SECRET_KEY must contain at least 32 characters')
    if settings.access_token_expire_minutes <= 0:
        raise ValueError('ACCESS_TOKEN_EXPIRE_MINUTES must be positive')
    return settings
