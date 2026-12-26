"""Admin paper submission routes."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentAdmin
from shackles.db.session import get_session
from shackles.schemas.paper_submission import (
    DeadlineUpdate,
    PaperSelectionUpdate,
    PaperSubmissionRead,
)
from shackles.services.audit import record_audit_log
from shackles.services.paper_submission_service import (
    PaperSubmissionService,
    serialize_submission,
)


router = APIRouter(tags=["admin-papers"])


@router.get(
    "/events/{event_id}/papers",
    response_model=list[PaperSubmissionRead],
)
async def list_papers(
    event_id: UUID,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> list[PaperSubmissionRead]:
    """List all paper submissions for an event (auto-backfilling locked teams)."""
    service = PaperSubmissionService(session)
    submissions = await service.list_for_event(event_id)
    if session.new or session.dirty:
        await session.commit()
        submissions = await service.papers.list_for_event(event_id)
    return [await serialize_submission(s) for s in submissions]


@router.post("/papers/{team_id}/selection", response_model=PaperSubmissionRead)
async def set_selection(
    team_id: UUID,
    payload: PaperSelectionUpdate,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> PaperSubmissionRead:
    """Set selection status (and optional deadline / email dispatch) for one team."""
    service = PaperSubmissionService(session)
    await service.set_selection(
        team_id, payload, admin_id=admin.id
    )
    await record_audit_log(
        session,
        action="PAPER_SELECTION_UPDATED",
        actor=admin,
        target=str(team_id),
        details={"status": payload.status.value, "notify": payload.notify},
    )
    await session.commit()
    submission = await service.get_for_team(team_id)
    return await serialize_submission(submission)


@router.post("/events/{event_id}/papers/publish")
async def publish_results(
    event_id: UUID,
    admin: CurrentAdmin,
    resend: bool = Query(default=False),
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Send result notifications to SELECTED / REJECTED teams."""
    service = PaperSubmissionService(session)
    result = await service.publish_selection_results(
        event_id, admin_id=admin.id, resend=resend
    )
    await record_audit_log(
        session,
        action="PAPER_RESULTS_PUBLISHED",
        actor=admin,
        target=str(event_id),
        details=result,
    )
    await session.commit()
    return result


@router.patch("/events/{event_id}/papers/abstract-deadline")
async def set_abstract_deadline(
    event_id: UUID,
    payload: DeadlineUpdate,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Update the abstract deadline for the event and all its submissions."""
    service = PaperSubmissionService(session)
    updated = await service.set_abstract_deadline(event_id, payload)
    await record_audit_log(
        session,
        action="ABSTRACT_DEADLINE_UPDATED",
        actor=admin,
        target=str(event_id),
        details={"deadline": payload.deadline.isoformat(), "updated": updated},
    )
    await session.commit()
    return {"updated": updated}


@router.patch("/events/{event_id}/papers/presentation-deadline")
async def set_presentation_deadline(
    event_id: UUID,
    payload: DeadlineUpdate,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Update the presentation deadline for selected teams."""
    service = PaperSubmissionService(session)
    updated = await service.set_presentation_deadline(event_id, payload)
    await record_audit_log(
        session,
        action="PRESENTATION_DEADLINE_UPDATED",
        actor=admin,
        target=str(event_id),
        details={"deadline": payload.deadline.isoformat(), "updated": updated},
    )
    await session.commit()
    return {"updated": updated}
