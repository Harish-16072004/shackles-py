"""Audit logging service for privileged admin actions."""

from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from shackles.models.admin_audit_log import AdminAuditLog
from shackles.models.user import User


async def record_audit_log(
    session: AsyncSession,
    *,
    action: str,
    actor: User,
    target: str | None = None,
    status: str = "SUCCESS",
    details: dict[str, Any] | None = None,
) -> AdminAuditLog:
    """Persist an AdminAuditLog row within the active transaction."""
    entry = AdminAuditLog(
        action=action,
        actor_id=str(actor.id),
        actor_email=actor.email,
        target=target,
        status=status,
        details=details,
    )
    session.add(entry)
    await session.flush()
    return entry
