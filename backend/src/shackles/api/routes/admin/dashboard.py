"""Admin dashboard stats."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentAdmin
from shackles.config import settings
from shackles.db.session import get_session
from shackles.models.accommodation import Accommodation
from shackles.models.contact_message import ContactMessage
from shackles.models.enums import KitStatus, PaymentStatus, RegistrationType, Role
from shackles.models.event import Event
from shackles.models.event_registration import EventRegistration
from shackles.models.payment import Payment
from shackles.models.user import User
from shackles.services.event_service import EventService


router = APIRouter(prefix="/dashboard", tags=["admin"])


@router.get("/stats")
async def dashboard_stats(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Overview counts for the admin dashboard."""
    total_users = await session.scalar(
        select(func.count()).select_from(User)
    ) or 0

    total_registered = await session.scalar(
        select(func.count())
        .select_from(User)
        .where(User.role == Role.PARTICIPANT.value)
    ) or 0

    verified_payments = await session.scalar(
        select(func.count())
        .select_from(Payment)
        .where(Payment.status == PaymentStatus.VERIFIED.value)
    ) or 0

    pending_payments = await session.scalar(
        select(func.count())
        .select_from(Payment)
        .where(Payment.status == PaymentStatus.PENDING.value)
    ) or 0

    kits_issued = await session.scalar(
        select(func.count())
        .select_from(User)
        .where(User.kit_status == KitStatus.ISSUED.value)
    ) or 0

    total_accommodations = await session.scalar(
        select(func.count()).select_from(Accommodation)
    ) or 0

    male_accommodations = await session.scalar(
        select(func.count())
        .select_from(Accommodation)
        .join(User, Accommodation.user_id == User.id)
        .where(func.upper(User.gender).in_(["MALE", "M"]))
    ) or 0

    female_accommodations = await session.scalar(
        select(func.count())
        .select_from(Accommodation)
        .join(User, Accommodation.user_id == User.id)
        .where(func.upper(User.gender).in_(["FEMALE", "F"]))
    ) or 0

    general_only = await session.scalar(
        select(func.count())
        .select_from(User)
        .where(
            User.role == Role.PARTICIPANT.value,
            User.registration_type == RegistrationType.GENERAL.value,
        )
    ) or 0

    workshop_only = await session.scalar(
        select(func.count())
        .select_from(User)
        .where(
            User.role == Role.PARTICIPANT.value,
            User.registration_type == RegistrationType.WORKSHOP.value,
        )
    ) or 0

    both_types = await session.scalar(
        select(func.count())
        .select_from(User)
        .where(
            User.role == Role.PARTICIPANT.value,
            User.registration_type == RegistrationType.COMBO.value,
        )
    ) or 0

    total_messages = await session.scalar(
        select(func.count()).select_from(ContactMessage)
    ) or 0

    events_rows = (
        await session.execute(
            select(Event)
            .where(Event.year == settings.active_year, Event.is_active.is_(True))
            .order_by(Event.name.asc())
        )
    ).scalars().all()

    events_data = []
    for ev in events_rows:
        reg_count = await session.scalar(
            select(func.count())
            .select_from(EventRegistration)
            .where(EventRegistration.event_id == ev.id)
        ) or 0
        events_data.append(
            {
                "id": str(ev.id),
                "name": ev.name,
                "type": ev.type,
                "category": ev.category,
                "registration_count": reg_count,
            }
        )

    return {
        "active_year": settings.active_year,
        "total_users": total_users,
        "total_registered_participants": total_registered,
        "verified_payments": verified_payments,
        "pending_payments": pending_payments,
        "general_only": general_only,
        "workshop_only": workshop_only,
        "both_types": both_types,
        "kits_issued": kits_issued,
        "total_accommodations": total_accommodations,
        "male_accommodations": male_accommodations,
        "female_accommodations": female_accommodations,
        "total_contact_messages": total_messages,
        "events": events_data,
    }


@router.get("/events/{event_id}/stats")
async def event_stats(
    event_id: UUID,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Per-event registration + attendance stats."""
    service = EventService(session)
    return await service.get_event_stats(event_id)


@router.get("/live")
async def live_dashboard_metrics(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Real-time operations snapshot for /admin/liveDashboard."""
    total_registrations = await session.scalar(
        select(func.count())
        .select_from(EventRegistration)
        .where(EventRegistration.year == settings.active_year)
    ) or 0
    total_attended = await session.scalar(
        select(func.count())
        .select_from(EventRegistration)
        .where(
            EventRegistration.year == settings.active_year,
            EventRegistration.attended.is_(True),
        )
    ) or 0
    kits_issued = await session.scalar(
        select(func.count())
        .select_from(User)
        .where(User.kit_status == KitStatus.ISSUED.value)
    ) or 0
    verified_revenue = await session.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0))
        .where(Payment.status == PaymentStatus.VERIFIED.value)
    ) or 0
    pending_payments = await session.scalar(
        select(func.count())
        .select_from(Payment)
        .where(Payment.status == PaymentStatus.PENDING.value)
    ) or 0

    events = (
        await session.execute(
            select(Event)
            .where(Event.year == settings.active_year, Event.is_active.is_(True))
            .order_by(Event.name.asc())
        )
    ).scalars().all()

    event_breakdown = []
    for ev in events:
        reg_count = await session.scalar(
            select(func.count())
            .select_from(EventRegistration)
            .where(EventRegistration.event_id == ev.id)
        ) or 0
        att_count = await session.scalar(
            select(func.count())
            .select_from(EventRegistration)
            .where(
                EventRegistration.event_id == ev.id,
                EventRegistration.attended.is_(True),
            )
        ) or 0
        event_breakdown.append(
            {
                "id": str(ev.id),
                "name": ev.name,
                "category": ev.category,
                "type": ev.type,
                "venue": ev.venue,
                "registered": reg_count,
                "attended": att_count,
                "max_participants": ev.max_participants,
            }
        )

    return {
        "active_year": settings.active_year,
        "total_registrations": total_registrations,
        "total_attended": total_attended,
        "kits_issued": kits_issued,
        "verified_revenue": int(verified_revenue),
        "pending_payments": pending_payments,
        "events": event_breakdown,
    }