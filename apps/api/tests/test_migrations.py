"""Tests for Alembic database migrations (fresh DB, pre-Alembic upgrade, downgrade)."""

from pathlib import Path

from alembic import command
from sqlalchemy import create_engine, inspect, text

from apps.api.app.migrations import make_alembic_config, upgrade_database


def test_fresh_upgrade_and_downgrade(tmp_path: Path):
    db_url = f"sqlite:///{tmp_path / 'fresh.db'}"
    upgrade_database(db_url)

    eng = create_engine(db_url)
    try:
        inspector = inspect(eng)
        tables = set(inspector.get_table_names())
        assert "experiments" in tables
        assert "experiment_checkpoints" in tables
        columns = {c["name"] for c in inspector.get_columns("experiments")}
        assert {"scenario_id", "parent_id", "fork_day", "updated_at", "bookmarked"} <= columns
    finally:
        eng.dispose()

    command.downgrade(make_alembic_config(db_url), "0001")
    eng = create_engine(db_url)
    try:
        tables = set(inspect(eng).get_table_names())
        assert "experiments" in tables
        assert "experiment_checkpoints" not in tables
    finally:
        eng.dispose()


def test_upgrade_pre_alembic_existing_table(tmp_path: Path):
    db_url = f"sqlite:///{tmp_path / 'legacy.db'}"
    eng = create_engine(db_url)
    with eng.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE experiments (
                    id VARCHAR(36) PRIMARY KEY,
                    owner VARCHAR(64) NOT NULL,
                    name VARCHAR(100) NOT NULL,
                    created_at VARCHAR(40) NOT NULL,
                    config JSON NOT NULL,
                    status VARCHAR(20) NOT NULL,
                    completed INTEGER NOT NULL,
                    result JSON,
                    error VARCHAR(500)
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO experiments (id, owner, name, created_at, config, status, completed)
                VALUES ('legacy-1', 'guest-1234567890123456789012345678', 'Old Run',
                        '2026-12-28T00:00:00+00:00', '{}', 'completed', 20)
                """
            )
        )
    eng.dispose()

    upgrade_database(db_url)

    eng = create_engine(db_url)
    try:
        with eng.connect() as conn:
            row = conn.execute(
                text(
                    "SELECT id, scenario_id, bookmarked, parent_id "
                    "FROM experiments WHERE id='legacy-1'"
                )
            ).fetchone()
            assert row is not None
            assert row[0] == "legacy-1"
            assert row[1] == "carless-city"
            assert row[2] in (0, False)
            assert row[3] is None
    finally:
        eng.dispose()
