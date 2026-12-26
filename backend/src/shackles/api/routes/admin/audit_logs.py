"""Admin audit log viewer routes."""

from datetime import datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentAdmin
from shackles.db.session import get_session
from shackles.models.admin_audit_log import AdminAuditLog
from shackles.schemas.common import ApiRead
from shackles.services.security import escape_like

router = APIRouter(prefix="/audit-logs", tags=["admin-audit"])


class AdminAuditLogRead(ApiRead):
    """Serialized audit log record."""

    id: UUID
    action: str
    actor_id: str
    actor_email: str | None
    target: str | None
    status: str
    details: dict[str, Any] | None
    created_at: datetime


@router.get("")
async def list_audit_logs(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    action: str | None = Query(default=None, max_length=120),
    actor_email: str | None = Query(default=None, max_length=255),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
) -> dict:
    """List paginated AdminAuditLog entries."""
    stmt = select(AdminAuditLog)
    count_stmt = select(func.count()).select_from(AdminAuditLog)

    if action and action.strip():
        cond = func.lower(AdminAuditLog.action).like(
            f"%{escape_like(action.strip().lower())}%", escape="\\"
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    if actor_email and actor_email.strip():
        cond = func.lower(func.coalesce(AdminAuditLog.actor_email, "")).like(
            f"%{escape_like(actor_email.strip().lower())}%", escape="\\"
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = await session.scalar(count_stmt) or 0
    stmt = (
        stmt.order_by(AdminAuditLog.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
    )
    rows = (await session.execute(stmt)).scalars().all()

    return {
        "items": [AdminAuditLogRead.model_validate(r) for r in rows],
        "total": total,
        "page": page,
        "limit": limit,
        "pages": max(1, (total + limit - 1) // limit),
    }
