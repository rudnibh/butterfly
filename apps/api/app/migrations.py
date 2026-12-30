"""Programmatic Alembic migration helper safe for fresh and pre-Alembic databases."""

from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect

from apps.api.app.database import DATABASE_URL

ALEMBIC_INI = Path(__file__).resolve().parents[3] / "alembic.ini"


def make_alembic_config(database_url: str | None = None) -> Config:
    url = database_url or DATABASE_URL
    cfg = Config(str(ALEMBIC_INI))
    cfg.set_main_option("sqlalchemy.url", url)
    return cfg


def upgrade_database(database_url: str | None = None) -> None:
    url = database_url or DATABASE_URL
    cfg = make_alembic_config(url)
    temp_engine = create_engine(
        url,
        connect_args={"check_same_thread": False} if url.startswith("sqlite") else {},
    )
    try:
        tables = set(inspect(temp_engine).get_table_names())
    finally:
        temp_engine.dispose()

    # Pre-Alembic databases created by SQLAlchemy create_all() only have `experiments` (v1 schema).
    if "experiments" in tables and "alembic_version" not in tables:
        command.stamp(cfg, "0001")

    command.upgrade(cfg, "head")
