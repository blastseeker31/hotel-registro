import os

DATABASE_URL: str = os.getenv(
    "DATABASE_URL",
    "postgresql+asyncpg://hotel:hotel_registro_2026@db:5432/hotel_registro",
)
