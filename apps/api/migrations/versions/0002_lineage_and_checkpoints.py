"""Add scenario lineage, bookmark metadata, and checkpoint storage table.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-30 00:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | Sequence[str] | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("experiments") as batch:
        batch.add_column(
            sa.Column(
                "scenario_id",
                sa.String(length=64),
                nullable=False,
                server_default="carless-city",
            )
        )
        batch.add_column(sa.Column("parent_id", sa.String(length=36), nullable=True))
        batch.add_column(sa.Column("fork_day", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("updated_at", sa.String(length=40), nullable=True))
        batch.add_column(
            sa.Column(
                "bookmarked",
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
            )
        )
        batch.create_index("ix_experiments_scenario_id", ["scenario_id"])
        batch.create_index("ix_experiments_parent_id", ["parent_id"])
        batch.create_index("ix_experiments_created_at", ["created_at"])
        batch.create_index("ix_experiments_status", ["status"])
        batch.create_foreign_key(
            "fk_experiments_parent_id",
            "experiments",
            ["parent_id"],
            ["id"],
            ondelete="SET NULL",
        )

    op.create_table(
        "experiment_checkpoints",
        sa.Column("experiment_id", sa.String(length=36), nullable=False),
        sa.Column("model_version", sa.String(length=64), nullable=False),
        sa.Column("checkpoints", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(
            ["experiment_id"],
            ["experiments.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("experiment_id"),
    )


def downgrade() -> None:
    op.drop_table("experiment_checkpoints")
    with op.batch_alter_table("experiments") as batch:
        batch.drop_constraint("fk_experiments_parent_id", type_="foreignkey")
        batch.drop_index("ix_experiments_status")
        batch.drop_index("ix_experiments_created_at")
        batch.drop_index("ix_experiments_parent_id")
        batch.drop_index("ix_experiments_scenario_id")
        batch.drop_column("bookmarked")
        batch.drop_column("updated_at")
        batch.drop_column("fork_day")
        batch.drop_column("parent_id")
        batch.drop_column("scenario_id")
