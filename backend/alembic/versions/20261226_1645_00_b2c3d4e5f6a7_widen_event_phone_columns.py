"""widen Event coordinatorPhone and contactPhone to VARCHAR(120)

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-12-26 16:45:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = "a1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Allow multiple pipe-separated phone numbers in Event phone columns."""
    op.alter_column(
        "Event",
        "coordinatorPhone",
        existing_type=sa.String(length=20),
        type_=sa.String(length=120),
        existing_nullable=True,
    )
    op.alter_column(
        "Event",
        "contactPhone",
        existing_type=sa.String(length=20),
        type_=sa.String(length=120),
        existing_nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        "Event",
        "contactPhone",
        existing_type=sa.String(length=120),
        type_=sa.String(length=20),
        existing_nullable=True,
    )
    op.alter_column(
        "Event",
        "coordinatorPhone",
        existing_type=sa.String(length=120),
        type_=sa.String(length=20),
        existing_nullable=True,
    )
