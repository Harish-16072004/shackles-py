"""EventScore model — simplified JSONB score sheet per team or participant."""

from decimal import Decimal
from typing import TYPE_CHECKING, Any
from uuid import UUID

from sqlalchemy import ForeignKey, Index, Numeric, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from shackles.db.base import Base
from shackles.models.mixins import TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from shackles.models.event import Event
    from shackles.models.event_rubric import EventRubric
    from shackles.models.team import Team
    from shackles.models.user import User


class EventScore(UUIDMixin, TimestampMixin, Base):
    """Score record for a team or individual user in an event."""

    __tablename__ = "EventScore"

    event_id: Mapped[UUID] = mapped_column(
        "eventId",
        PG_UUID(as_uuid=True),
        ForeignKey("Event.id", ondelete="CASCADE"),
        nullable=False,
    )
    rubric_id: Mapped[UUID] = mapped_column(
        "rubricId",
        PG_UUID(as_uuid=True),
        ForeignKey("EventRubric.id", ondelete="CASCADE"),
        nullable=False,
    )
    team_id: Mapped[UUID | None] = mapped_column(
        "teamId",
        PG_UUID(as_uuid=True),
        ForeignKey("Team.id", ondelete="CASCADE"),
        nullable=True,
    )
    user_id: Mapped[UUID | None] = mapped_column(
        "userId",
        PG_UUID(as_uuid=True),
        ForeignKey("User.id", ondelete="CASCADE"),
        nullable=True,
    )
    scores: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    total_score: Mapped[Decimal] = mapped_column(
        "totalScore", Numeric(6, 2), default=Decimal("0"), nullable=False
    )
    notes: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    updated_by: Mapped[str | None] = mapped_column(
        "updatedBy", String(100), nullable=True
    )

    # ---- Relationships ----
    event: Mapped["Event"] = relationship(back_populates="scores")
    rubric: Mapped["EventRubric"] = relationship(back_populates="scores")
    team: Mapped["Team | None"] = relationship(back_populates="scores")
    user: Mapped["User | None"] = relationship(back_populates="event_scores")

    __table_args__ = (
        UniqueConstraint("eventId", "teamId", name="EventScore_eventId_teamId_key"),
        UniqueConstraint("eventId", "userId", name="EventScore_eventId_userId_key"),
        Index("EventScore_eventId_totalScore_idx", "eventId", "totalScore"),
    )

    def __repr__(self) -> str:
        target = f"team={self.team_id}" if self.team_id else f"user={self.user_id}"
        return f"<EventScore event={self.event_id} {target} total={self.total_score}>"
