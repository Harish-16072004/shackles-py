"""Participant accommodation routes — request, view, cancel."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentUser
from shackles.db.session import get_session
from shackles.errors import ALREADY_EXISTS, NOT_FOUND, DomainError
from shackles.models.accommodation import Accommodation
from shackles.repositories.accommodation_repo import AccommodationRepository
from shackles.schemas.accommodation import AccommodationCreate, AccommodationRead
from shackles.schemas.common import MessageResponse


router = APIRouter(prefix="/accommodation", tags=["accommodation"])


@router.get("/me", response_model=AccommodationRead | None)
async def get_my_accommodation(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> AccommodationRead | None:
    """Return the current user's accommodation request, or null if none."""
    repo = AccommodationRepository(session)
    acc = await repo.get_by_user_id(user.id)
    if acc is None:
        return None
    return AccommodationRead.model_validate(acc)


@router.post("", response_model=AccommodationRead, status_code=201)
async def request_accommodation(
    payload: AccommodationCreate,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> AccommodationRead:
    """Create or replace an accommodation request for a verified participant."""
    from sqlalchemy.exc import IntegrityError
    from shackles.config import settings
    from shackles.errors import PAYMENT_NOT_VERIFIED
    from shackles.services.payment_service import PaymentService

    if not await PaymentService(session).is_verified_for_year(user.id, settings.active_year):
        raise DomainError(
            PAYMENT_NOT_VERIFIED,
            "Verify your registration payment before requesting accommodation.",
        )

    repo = AccommodationRepository(session)
    existing = await repo.get_by_user_id(user.id)

    if existing is not None:
        existing.days = payload.days
        await session.flush()
        await session.refresh(existing)
        await session.commit()
        return AccommodationRead.model_validate(existing)

    try:
        acc = await repo.create(
            user_id=user.id,
            days=payload.days,
        )
        await session.commit()
        await session.refresh(acc)
        return AccommodationRead.model_validate(acc)
    except IntegrityError as exc:
        await session.rollback()
        raise DomainError(
            ALREADY_EXISTS,
            "An accommodation request already exists for this user.",
        ) from exc


@router.delete("/me", response_model=MessageResponse)
async def cancel_accommodation(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> MessageResponse:
    """Cancel/delete the current user's accommodation request."""
    repo = AccommodationRepository(session)
    acc = await repo.get_by_user_id(user.id)
    if acc is None:
        raise DomainError(
            NOT_FOUND,
            "No accommodation request found.",
        )
    await repo.delete(acc.id)
    await session.commit()
    return MessageResponse(message="Accommodation request cancelled.")
