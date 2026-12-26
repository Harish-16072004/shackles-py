"""EventRubric model — simplified JSONB scoring rubric per event."""

from typing import TYPE_CHECKING, Any
from uuid import UUID

from sqlalchemy import ForeignKey, Index, Integer, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from shackles.db.base import Base
from shackles.models.mixins import TimestampMixin, UUIDMixin

if TYPE_CHECKING:
    from shackles.models.event import Event
    from shackles.models.event_score import EventScore


class EventRubric(UUIDMixin, TimestampMixin, Base):
    """Scoring rubric for an event (replaces legacy MarkingCriteria/CriteriaComponent)."""

    __tablename__ = "EventRubric"

    event_id: Mapped[UUID] = mapped_column(
        "eventId",
        PG_UUID(as_uuid=True),
        ForeignKey("Event.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    title: Mapped[str] = mapped_column(
        String(200), default="Scoring Rubric", nullable=False
    )
    number_of_judges: Mapped[int] = mapped_column(
        "numberOfJudges", Integer, default=1, nullable=False
    )
    max_total_marks: Mapped[int] = mapped_column(
        "maxTotalMarks", Integer, default=100, nullable=False
    )
    criteria: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB, nullable=False, default=list
    )

    # ---- Relationships ----
    event: Mapped["Event"] = relationship(back_populates="rubric")
    scores: Mapped[list["EventScore"]] = relationship(
        back_populates="rubric",
        cascade="all, delete-orphan",
    )

    __table_args__ = (Index("EventRubric_eventId_idx", "eventId"),)

    def __repr__(self) -> str:
        return f"<EventRubric event={self.event_id} max={self.max_total_marks}>"
