"""Event registration routes — sign up, list my registrations."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentUser
from shackles.db.session import get_session
from shackles.schemas.event_registration import (
    EventRegistrationCreate,
    EventRegistrationRead,
)
from shackles.services.registration_service import RegistrationService


router = APIRouter(tags=["registrations"])


@router.post(
    "/events/{event_id}/register",
    response_model=EventRegistrationRead,
    status_code=201,
)
async def register_for_event(
    event_id: UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> EventRegistrationRead:
    """Register the current user for an INDIVIDUAL event."""
    service = RegistrationService(session)
    registration = await service.register_individual(user.id, event_id)
    await session.commit()
    return EventRegistrationRead.model_validate(registration)


@router.get("/registrations/me")
async def list_my_registrations(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[dict]:
    """List all registrations for the current user enriched with event & team metadata."""
    service = RegistrationService(session)
    registrations = await service.list_my_registrations(user.id)
    out: list[dict] = []
    for r in registrations:
        item = EventRegistrationRead.model_validate(r).model_dump(mode="json")
        ev = r.event
        item["event"] = (
            {
                "id": str(ev.id),
                "name": ev.name,
                "type": ev.type,
                "category": ev.category,
                "venue": ev.venue,
                "day_label": ev.day_label,
                "participation_mode": ev.participation_mode,
                "requires_document_submission": bool(ev.requires_document_submission),
            }
            if ev
            else None
        )
        t = r.team
        item["team"] = (
            {
                "id": str(t.id),
                "name": t.name,
                "status": t.status,
                "team_code": t.team_code,
                "join_code": t.join_code,
                "leader_user_id": str(t.leader_user_id) if t.leader_user_id else None,
            }
            if t
            else None
        )
        out.append(item)
    return out