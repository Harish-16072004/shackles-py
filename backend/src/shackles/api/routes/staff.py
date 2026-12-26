"""Staff self-service routes — current staff assignments and permissions."""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from shackles.api.deps import CurrentStaff
from shackles.db.session import get_session
from shackles.models.event_staff_assignment import EventStaffAssignment
from shackles.schemas.event import EventRead
from shackles.services.permissions import get_permissions_by_role

router = APIRouter(prefix="/staff", tags=["staff"])


@router.get("/assignments")
async def my_assignments(
    staff: CurrentStaff,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Return the authenticated staff member's permissions and assigned events."""
    stmt = (
        select(EventStaffAssignment)
        .where(EventStaffAssignment.user_id == staff.id)
        .options(selectinload(EventStaffAssignment.event))
    )
    rows = (await session.execute(stmt)).scalars().all()

    assignments = [
        {
            "id": str(row.id),
            "event_id": str(row.event_id),
            "staff_role": row.staff_role,
            "event": EventRead.model_validate(row.event) if row.event else None,
        }
        for row in rows
    ]

    return {
        "role": staff.role,
        "permissions": get_permissions_by_role(staff.role),
        "assignments": assignments,
    }
