"""Admin & Coordinator marking routes — EventRubric & EventScore (simplified JSONB)."""

from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from shackles.api.deps import require_permission
from shackles.db.session import get_session
from shackles.errors import FORBIDDEN, INVALID_INPUT, NOT_FOUND, DomainError
from shackles.models.enums import Permission, Role
from shackles.models.event_rubric import EventRubric
from shackles.models.event_score import EventScore
from shackles.models.event_staff_assignment import EventStaffAssignment
from shackles.models.user import User
from shackles.schemas.common import ApiRead
from shackles.services.audit import record_audit_log

router = APIRouter(tags=["admin-marking"])


async def _ensure_event_access(session: AsyncSession, actor: User, event_id: UUID) -> None:
    if actor.role == Role.ADMIN.value:
        return
    assigned = (
        await session.execute(
            select(EventStaffAssignment.id).where(
                EventStaffAssignment.event_id == event_id,
                EventStaffAssignment.user_id == actor.id,
            )
        )
    ).scalar_one_or_none()
    if assigned is None:
        raise DomainError(FORBIDDEN, "You are not assigned to manage scores for this event.")


class RubricUpsertRequest(BaseModel):
    title: str = Field(default="Scoring Rubric", min_length=1, max_length=200)
    number_of_judges: int = Field(default=1, ge=1, le=20)
    max_total_marks: int = Field(default=100, ge=1, le=10000)
    criteria: list[dict[str, Any]] = Field(default_factory=list)


class EventRubricRead(ApiRead):
    id: UUID
    event_id: UUID
    title: str
    number_of_judges: int
    max_total_marks: int
    criteria: list[dict[str, Any]]


class ScoreUpsertRequest(BaseModel):
    team_id: UUID | None = None
    user_id: UUID | None = None
    scores: dict[str, Any] = Field(default_factory=dict)
    total_score: Decimal | None = None
    notes: str | None = Field(default=None, max_length=2000)


class EventScoreRead(ApiRead):
    id: UUID
    event_id: UUID
    rubric_id: UUID
    team_id: UUID | None
    user_id: UUID | None
    scores: dict[str, Any]
    total_score: Decimal
    notes: str | None
    updated_by: str | None


def _to_valid_mark(val: Any) -> Decimal | None:
    if isinstance(val, bool):
        return None
    if isinstance(val, (int, float, Decimal)):
        d = Decimal(str(val))
        if d.is_nan() or d.is_infinite() or d < 0:
            raise DomainError(INVALID_INPUT, "Scores must be non-negative finite numbers.")
        return d
    return None


def _compute_total(scores: dict[str, Any]) -> Decimal:
    total = Decimal("0")
    for val in scores.values():
        num = _to_valid_mark(val)
        if num is not None:
            total += num
        elif isinstance(val, dict):
            for nested in val.values():
                nested_num = _to_valid_mark(nested)
                if nested_num is not None:
                    total += nested_num
    return total.quantize(Decimal("0.01"))


@router.put("/events/{event_id}/rubric", response_model=EventRubricRead)
@router.post("/events/{event_id}/criteria", response_model=EventRubricRead, status_code=201)
async def upsert_rubric(
    event_id: UUID,
    payload: RubricUpsertRequest,
    actor: User = Depends(require_permission(Permission.MANAGE_SCORES)),
    session: AsyncSession = Depends(get_session),
) -> EventRubricRead:
    """Create or update the scoring rubric for an event."""
    await _ensure_event_access(session, actor, event_id)
    result = await session.execute(
        select(EventRubric).where(EventRubric.event_id == event_id)
    )
    rubric = result.scalar_one_or_none()
    if rubric is None:
        rubric = EventRubric(
            event_id=event_id,
            title=payload.title,
            number_of_judges=payload.number_of_judges,
            max_total_marks=payload.max_total_marks,
            criteria=payload.criteria,
        )
        session.add(rubric)
    else:
        rubric.title = payload.title
        rubric.number_of_judges = payload.number_of_judges
        rubric.max_total_marks = payload.max_total_marks
        rubric.criteria = payload.criteria

    await record_audit_log(
        session,
        action="RUBRIC_UPSERTED",
        actor=actor,
        target=str(event_id),
        details={"title": payload.title, "max_total_marks": payload.max_total_marks},
    )
    await session.commit()
    await session.refresh(rubric)
    return EventRubricRead.model_validate(rubric)


@router.get("/events/{event_id}/rubric", response_model=EventRubricRead)
@router.get("/events/{event_id}/criteria", response_model=EventRubricRead)
async def get_rubric(
    event_id: UUID,
    actor: User = Depends(require_permission(Permission.MANAGE_SCORES)),
    session: AsyncSession = Depends(get_session),
) -> EventRubricRead:
    """Fetch the EventRubric for an event."""
    await _ensure_event_access(session, actor, event_id)
    result = await session.execute(
        select(EventRubric).where(EventRubric.event_id == event_id)
    )
    rubric = result.scalar_one_or_none()
    if rubric is None:
        raise DomainError(NOT_FOUND, "Rubric not found for this event.")
    return EventRubricRead.model_validate(rubric)


@router.post("/events/{event_id}/marks", response_model=EventScoreRead)
@router.put("/events/{event_id}/scores", response_model=EventScoreRead)
async def upsert_score(
    event_id: UUID,
    payload: ScoreUpsertRequest,
    actor: User = Depends(require_permission(Permission.MANAGE_SCORES)),
    session: AsyncSession = Depends(get_session),
) -> EventScoreRead:
    """Upsert scores for one team or individual participant."""
    await _ensure_event_access(session, actor, event_id)
    if bool(payload.team_id) == bool(payload.user_id):
        raise DomainError(
            INVALID_INPUT,
            "Provide exactly one of team_id or user_id.",
        )

    rubric = (
        await session.execute(
            select(EventRubric).where(EventRubric.event_id == event_id)
        )
    ).scalar_one_or_none()
    if rubric is None:
        raise DomainError(NOT_FOUND, "Configure a scoring rubric before allocating marks.")

    stmt = select(EventScore).where(EventScore.event_id == event_id)
    if payload.team_id:
        stmt = stmt.where(EventScore.team_id == payload.team_id)
    else:
        stmt = stmt.where(EventScore.user_id == payload.user_id)
    score = (await session.execute(stmt)).scalar_one_or_none()

    computed = _compute_total(payload.scores)
    if payload.total_score is not None:
        if payload.total_score < 0 or payload.total_score > Decimal(rubric.max_total_marks):
            raise DomainError(
                INVALID_INPUT,
                f"Total score must be between 0 and {rubric.max_total_marks}.",
            )
    if computed > Decimal(rubric.max_total_marks):
        raise DomainError(
            INVALID_INPUT,
            f"Computed total ({computed}) exceeds max_total_marks ({rubric.max_total_marks}).",
        )
    total = computed

    if score is None:
        score = EventScore(
            event_id=event_id,
            rubric_id=rubric.id,
            team_id=payload.team_id,
            user_id=payload.user_id,
            scores=payload.scores,
            total_score=total,
            notes=payload.notes,
            updated_by=actor.email,
        )
        session.add(score)
    else:
        score.scores = payload.scores
        score.total_score = total
        score.notes = payload.notes
        score.updated_by = actor.email

    await record_audit_log(
        session,
        action="SCORE_UPSERTED",
        actor=actor,
        target=str(payload.team_id or payload.user_id),
        details={"event_id": str(event_id), "total_score": float(total)},
    )
    await session.commit()
    await session.refresh(score)
    return EventScoreRead.model_validate(score)


@router.get("/events/{event_id}/leaderboard")
async def get_leaderboard(
    event_id: UUID,
    actor: User = Depends(require_permission(Permission.MANAGE_SCORES)),
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Sorted leaderboard for an event."""
    await _ensure_event_access(session, actor, event_id)
    stmt = (
        select(EventScore)
        .where(EventScore.event_id == event_id)
        .options(
            selectinload(EventScore.team),
            selectinload(EventScore.user),
        )
        .order_by(EventScore.total_score.desc(), EventScore.updated_at.asc())
    )
    rows = (await session.execute(stmt)).scalars().all()
    entries = []
    for idx, row in enumerate(rows, start=1):
        label = (
            row.team.name
            if row.team
            else (
                f"{row.user.first_name} {row.user.last_name}"
                if row.user
                else str(row.team_id or row.user_id)
            )
        )
        entries.append(
            {
                "rank": idx,
                "id": str(row.id),
                "team_id": str(row.team_id) if row.team_id else None,
                "user_id": str(row.user_id) if row.user_id else None,
                "label": label,
                "shackles_id": row.user.shackles_id if row.user else None,
                "scores": row.scores,
                "total_score": float(row.total_score),
                "notes": row.notes,
                "updated_by": row.updated_by,
            }
        )
    return {"event_id": str(event_id), "entries": entries}
