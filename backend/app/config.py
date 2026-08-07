from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """App configuration. Any field can be overridden by an environment variable
    of the same name, e.g. SECRET_KEY=... or DATABASE_URL=..."""

    SECRET_KEY: str = "dev-secret-change-me"
    DATABASE_URL: str = "sqlite:////data/app.db"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    JWT_ALGORITHM: str = "HS256"
    # Seeding only happens when this is true, so tests never depend on demo data.
    RUN_SEED: bool = False


settings = Settings()
