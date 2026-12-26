"""Admin routes for listing accommodation requests."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from shackles.api.deps import CurrentAdmin
from shackles.db.session import get_session
from shackles.repositories.accommodation_repo import AccommodationRepository
from shackles.schemas.accommodation import AccommodationRead


router = APIRouter(prefix="/accommodations", tags=["admin-accommodations"])


class AccommodationWithUser(AccommodationRead):
    """Accommodation with denormalised user fields for admin listing."""

    user_first_name: str = ""
    user_last_name: str = ""
    user_email: str = ""
    user_phone: str = ""
    user_college_name: str = ""
    user_gender: str | None = None


@router.get("", response_model=list[AccommodationWithUser])
async def list_accommodations(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    gender: str | None = Query(default=None, pattern="^(MALE|FEMALE)$"),
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[AccommodationWithUser]:
    """List all accommodation requests with user details.

    Optionally filter by user gender.
    """
    repo = AccommodationRepository(session)

    if gender:
        rows = await repo.list_by_user_gender(
            gender, limit=limit, offset=offset
        )
    else:
        rows = await repo.list_all(limit=limit, offset=offset)

    # Eagerly load users (they should already be loaded via relationship,
    # but refresh to be safe)
    out: list[AccommodationWithUser] = []
    for acc in rows:
        # Ensure user is loaded
        if acc.user is None:
            await session.refresh(acc, ["user"])
        u = acc.user
        out.append(
            AccommodationWithUser(
                id=acc.id,
                user_id=acc.user_id,
                days=acc.days,
                created_at=acc.created_at,
                user_first_name=u.first_name if u else "",
                user_last_name=u.last_name if u else "",
                user_email=u.email if u else "",
                user_phone=u.phone if u else "",
                user_college_name=u.college_name if u else "",
                user_gender=u.gender if u else None,
            )
        )
    return out
