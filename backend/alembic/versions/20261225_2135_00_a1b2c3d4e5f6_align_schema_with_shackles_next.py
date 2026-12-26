"""align schema with shackles-next dec 2026 migrations

Revision ID: a1b2c3d4e5f6
Revises: 365d63398a02
Create Date: 2026-12-25 21:35:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "365d63398a02"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Align schema with latest shackles-next migrations + simplified marking + audit logs."""
    # 1. User.sessionVersion
    op.add_column(
        "User",
        sa.Column("sessionVersion", sa.Integer(), server_default="0", nullable=False),
    )

    # 2. Event.venue
    op.add_column(
        "Event",
        sa.Column("venue", sa.String(length=255), nullable=True),
    )

    # 3. PaperSubmission.resultNotifiedAt
    op.add_column(
        "PaperSubmission",
        sa.Column("resultNotifiedAt", sa.DateTime(timezone=True), nullable=True),
    )

    # 4. ShacklesIdSequence.channel + updated unique constraint
    op.add_column(
        "ShacklesIdSequence",
        sa.Column("channel", sa.String(length=20), server_default="ONLINE", nullable=False),
    )
    op.drop_constraint(
        "ShacklesIdSequence_year_registrationType_key",
        "ShacklesIdSequence",
        type_="unique",
    )
    op.create_unique_constraint(
        "ShacklesIdSequence_year_registrationType_channel_key",
        "ShacklesIdSequence",
        ["year", "registrationType", "channel"],
    )

    # 5. AdminAuditLog
    op.create_table(
        "AdminAuditLog",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("action", sa.String(length=120), nullable=False),
        sa.Column("actorId", sa.String(length=64), nullable=False),
        sa.Column("actorEmail", sa.String(length=255), nullable=True),
        sa.Column("target", sa.String(length=255), nullable=True),
        sa.Column("status", sa.String(length=30), server_default="SUCCESS", nullable=False),
        sa.Column("details", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "createdAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("AdminAuditLog_createdAt_idx", "AdminAuditLog", ["createdAt"])
    op.create_index(
        "AdminAuditLog_action_createdAt_idx",
        "AdminAuditLog",
        ["action", "createdAt"],
    )
    op.create_index(
        "AdminAuditLog_actorId_createdAt_idx",
        "AdminAuditLog",
        ["actorId", "createdAt"],
    )

    # 6. Simplified marking tables: EventRubric & EventScore
    op.create_table(
        "EventRubric",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("eventId", sa.UUID(), nullable=False),
        sa.Column("title", sa.String(length=200), server_default="Scoring Rubric", nullable=False),
        sa.Column("numberOfJudges", sa.Integer(), server_default="1", nullable=False),
        sa.Column("maxTotalMarks", sa.Integer(), server_default="100", nullable=False),
        sa.Column("criteria", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "createdAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updatedAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["eventId"], ["Event.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("eventId"),
    )
    op.create_index("EventRubric_eventId_idx", "EventRubric", ["eventId"])

    op.create_table(
        "EventScore",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("eventId", sa.UUID(), nullable=False),
        sa.Column("rubricId", sa.UUID(), nullable=False),
        sa.Column("teamId", sa.UUID(), nullable=True),
        sa.Column("userId", sa.UUID(), nullable=True),
        sa.Column("scores", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("totalScore", sa.Numeric(precision=6, scale=2), server_default="0", nullable=False),
        sa.Column("notes", sa.String(length=2000), nullable=True),
        sa.Column("updatedBy", sa.String(length=100), nullable=True),
        sa.Column(
            "createdAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updatedAt",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["eventId"], ["Event.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["rubricId"], ["EventRubric.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["teamId"], ["Team.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["userId"], ["User.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("eventId", "teamId", name="EventScore_eventId_teamId_key"),
        sa.UniqueConstraint("eventId", "userId", name="EventScore_eventId_userId_key"),
    )
    op.create_index(
        "EventScore_eventId_totalScore_idx",
        "EventScore",
        ["eventId", "totalScore"],
    )

    # 7. Drop legacy RolePermission table (permissions are static in code now)
    op.execute('DROP TABLE IF EXISTS "RolePermission" CASCADE')


def downgrade() -> None:
    op.drop_index("EventScore_eventId_totalScore_idx", table_name="EventScore")
    op.drop_table("EventScore")
    op.drop_index("EventRubric_eventId_idx", table_name="EventRubric")
    op.drop_table("EventRubric")
    op.drop_index("AdminAuditLog_actorId_createdAt_idx", table_name="AdminAuditLog")
    op.drop_index("AdminAuditLog_action_createdAt_idx", table_name="AdminAuditLog")
    op.drop_index("AdminAuditLog_createdAt_idx", table_name="AdminAuditLog")
    op.drop_table("AdminAuditLog")
    op.drop_constraint(
        "ShacklesIdSequence_year_registrationType_channel_key",
        "ShacklesIdSequence",
        type_="unique",
    )
    op.create_unique_constraint(
        "ShacklesIdSequence_year_registrationType_key",
        "ShacklesIdSequence",
        ["year", "registrationType"],
    )
    op.drop_column("ShacklesIdSequence", "channel")
    op.drop_column("PaperSubmission", "resultNotifiedAt")
    op.drop_column("Event", "venue")
    op.drop_column("User", "sessionVersion")
