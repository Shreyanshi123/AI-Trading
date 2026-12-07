from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    GEMINI_API_KEY: str
    DEFAULT_MODEL: str = "gemini-3.5-flash"

    # Production Fallback Chain: prioritize fast, available Gemini models first
    FALLBACK_MODELS: List[str] = [
        "gemini-3.5-flash",
        "gemini-3.5-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-3.1-flash-lite",
    ]
    DEFAULT_TEMPERATURE: float = 0.1

    # Auth: set JWT_SECRET in .env for production. If empty, a random secret is
    # generated at boot (all sessions are invalidated on every server restart).
    JWT_SECRET: str = ""
    JWT_EXPIRE_MINUTES: int = 60 * 12

    # Paper-trading defaults (Indian market)
    DEFAULT_CURRENCY: str = "INR"
    STARTING_CAPITAL: float = 100000.0
    DB_PATH: str = "./quantmind_ledger.db"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")


settings = Settings()
