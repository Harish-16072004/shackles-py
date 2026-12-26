"""AdminAuditLog model — immutable audit trail for privileged admin actions."""

from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Index, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from shackles.db.base import Base
from shackles.models.mixins import UUIDMixin


class AdminAuditLog(UUIDMixin, Base):
    """Records privileged admin operations for compliance and debugging."""

    __tablename__ = "AdminAuditLog"

    action: Mapped[str] = mapped_column(String(120), nullable=False)
    actor_id: Mapped[str] = mapped_column("actorId", String(64), nullable=False)
    actor_email: Mapped[str | None] = mapped_column(
        "actorEmail", String(255), nullable=True
    )
    target: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(
        String(30), default="SUCCESS", nullable=False
    )
    details: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        "createdAt",
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    __table_args__ = (
        Index("AdminAuditLog_createdAt_idx", "createdAt"),
        Index("AdminAuditLog_action_createdAt_idx", "action", "createdAt"),
        Index("AdminAuditLog_actorId_createdAt_idx", "actorId", "createdAt"),
    )

    def __repr__(self) -> str:
        return f"<AdminAuditLog {self.action} actor={self.actor_id} status={self.status}>"
