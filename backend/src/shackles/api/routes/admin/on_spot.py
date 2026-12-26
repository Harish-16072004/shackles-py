"""Admin routes for listing on-spot registration profiles."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentAdmin
from shackles.db.session import get_session
from shackles.repositories.on_spot_profile_repo import OnSpotProfileRepository
from shackles.schemas.on_spot_profile import OnSpotProfileRead


router = APIRouter(prefix="/on-spot-profiles", tags=["admin-on-spot"])


@router.get("", response_model=list[OnSpotProfileRead])
async def list_on_spot_profiles(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    station: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[OnSpotProfileRead]:
    """List on-spot registration profiles.

    Optionally filter by station ID.
    """
    repo = OnSpotProfileRepository(session)
    if station:
        rows = await repo.list_by_station(station, limit=limit, offset=offset)
    else:
        rows = await repo.list(limit=limit, offset=offset)
    return [OnSpotProfileRead.model_validate(r) for r in rows]
