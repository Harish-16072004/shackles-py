"""Team routes — create, join, invite, lock, remove member, view, paper submissions."""

from datetime import datetime, timezone
from pathlib import Path
import re
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentUser
from shackles.config import settings
from shackles.db.session import get_session
from shackles.errors import (
    DEADLINE_PASSED,
    FORBIDDEN,
    INVALID_INPUT,
    NOT_SELECTED,
    TEAM_NOT_FOUND,
    UNAUTHORIZED,
    DomainError,
)
from shackles.models.enums import PaperSelectionStatus, Role
from shackles.repositories.team_repo import TeamRepository
from shackles.schemas.common import MessageResponse
from shackles.schemas.paper_submission import PaperSubmissionRead
from shackles.schemas.team import (
    TeamDetailRead,
    TeamJoinWithInvite,
    TeamRead,
)
from shackles.schemas.team_invite import TeamInviteCreate, TeamInviteRead
from shackles.services import storage
from shackles.services.paper_submission_service import (
    PaperSubmissionService,
    serialize_submission,
)
from shackles.services.rate_limit import LIMIT_UPLOAD, limiter
from shackles.services.security import (
    matches_file_magic,
    read_upload_limited,
    safe_filename,
    validate_safe_href,
)
from shackles.services.team_service import TeamService


router = APIRouter(prefix="/teams", tags=["teams"])


class CreateTeamRequest(BaseModel):
    """Body for POST /api/teams."""

    event_id: UUID
    name: str = Field(min_length=3, max_length=40)


class JoinTeamRequest(BaseModel):
    """Body for POST /api/teams/join."""

    event_id: UUID | None = None
    join_code: str | None = Field(default=None, min_length=4, max_length=20)
    team_code: str | None = Field(default=None, min_length=4, max_length=20)


@router.get("/me", response_model=list[TeamRead])
async def list_my_teams(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[TeamRead]:
    """List all teams the current user belongs to in the active year."""
    service = TeamService(session)
    teams = await service.list_my_teams(user.id)
    return [TeamRead.model_validate(t) for t in teams]


@router.post("", response_model=TeamRead, status_code=201)
async def create_team(
    payload: CreateTeamRequest,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> TeamRead:
    """Create a new team for a TEAM event. Caller becomes the leader."""
    service = TeamService(session)
    team = await service.create_team(user.id, payload.event_id, payload.name)
    await session.commit()
    await session.refresh(team)
    return TeamRead.model_validate(team)


@router.post("/join", response_model=TeamRead)
async def join_team(
    payload: JoinTeamRequest,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> TeamRead:
    """Join a team by join_code (global) or team_code (event-scoped)."""
    service = TeamService(session)

    if payload.join_code:
        code = payload.join_code.strip().upper()
        try:
            team = await service.join_by_join_code(user.id, code)
        except DomainError as exc:
            if payload.event_id and exc.code == "JOIN_CODE_INVALID":
                team = await service.join_by_team_code(user.id, payload.event_id, code)
            else:
                raise
    elif payload.team_code and payload.event_id:
        team = await service.join_by_team_code(
            user.id, payload.event_id, payload.team_code.strip().upper()
        )
    else:
        raise DomainError(
            INVALID_INPUT,
            "Provide either join_code or (team_code + event_id).",
        )

    await session.commit()
    await session.refresh(team)
    return TeamRead.model_validate(team)


@router.post("/join-by-invite", response_model=TeamRead)
async def join_team_by_invite(
    payload: TeamJoinWithInvite,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> TeamRead:
    """Join a team using an emailed invitation token."""
    service = TeamService(session)
    team = await service.join_by_invite_token(
        user_id=user.id,
        event_id=payload.event_id,
        team_code=payload.team_code,
        invite_token=payload.invite_token,
    )
    await session.commit()
    await session.refresh(team)
    return TeamRead.model_validate(team)


@router.get("/{team_id}", response_model=TeamDetailRead)
async def get_team(
    team_id: UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> TeamDetailRead:
    """Fetch a team with its members (members/leader/admin/coordinator only)."""
    service = TeamService(session)
    team = await service.get_team_with_members(team_id)

    is_staff = user.role in (Role.ADMIN.value, Role.COORDINATOR.value)
    is_leader = team.leader_user_id == user.id
    member_user_ids = {reg.user_id for reg in team.members} | {team.leader_user_id}
    if not is_staff and user.id not in member_user_ids:
        raise DomainError(FORBIDDEN, "You are not authorized to view this team.")

    members = [
        {
            "user_id": reg.user_id,
            "first_name": reg.user.first_name if reg.user else "",
            "last_name": reg.user.last_name if reg.user else "",
            "email": reg.user.email if reg.user else "",
            "role": reg.member_role,
        }
        for reg in team.members
    ]

    ev = team.__dict__.get("event")
    event_summary = (
        {
            "id": ev.id,
            "name": ev.name,
            "requires_document_submission": bool(ev.requires_document_submission),
            "submission_deadline": ev.submission_deadline,
        }
        if ev is not None
        else None
    )

    show_join_code = is_leader or is_staff

    return TeamDetailRead(
        id=team.id,
        event_id=team.event_id,
        name=team.name,
        team_code=team.team_code,
        join_code=team.join_code if show_join_code else None,
        join_code_expires_at=team.join_code_expires_at if show_join_code else None,
        status=team.status,  # type: ignore[arg-type]
        member_count=team.member_count,
        leader_user_id=team.leader_user_id,
        leader_contact_phone_snapshot=team.leader_contact_phone_snapshot,
        leader_contact_email_snapshot=team.leader_contact_email_snapshot,
        locked_at=team.locked_at,
        created_at=team.created_at,
        updated_at=team.updated_at,
        event=event_summary,  # type: ignore[arg-type]
        members=members,  # type: ignore[arg-type]
    )


@router.post("/{team_id}/lock", response_model=TeamRead)
async def lock_team(
    team_id: UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> TeamRead:
    """Lock a team. Allowed for the leader or any ADMIN/COORDINATOR."""
    service = TeamService(session)
    team = await service.lock_team(team_id, requesting_user_id=user.id)
    await session.commit()
    await session.refresh(team)
    return TeamRead.model_validate(team)


@router.post(
    "/{team_id}/invites",
    response_model=list[TeamInviteRead],
    status_code=201,
)
async def create_team_invites(
    team_id: UUID,
    payload: TeamInviteCreate,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[TeamInviteRead]:
    """Send email invitations to join the team (team leader only)."""
    service = TeamService(session)
    invites = await service.create_invites(
        team_id=team_id,
        requesting_user_id=user.id,
        emails=[str(e) for e in payload.emails],
    )
    await session.commit()
    return [TeamInviteRead.model_validate(i) for i in invites]


@router.get("/{team_id}/invites", response_model=list[TeamInviteRead])
async def list_team_invites(
    team_id: UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> list[TeamInviteRead]:
    """List active invitations for a team (leader or staff only)."""
    service = TeamService(session)
    invites = await service.list_invites_for_team(
        team_id=team_id,
        requesting_user_id=user.id,
    )
    return [TeamInviteRead.model_validate(i) for i in invites]


@router.delete(
    "/{team_id}/members/{member_user_id}",
    response_model=MessageResponse,
)
async def remove_team_member(
    team_id: UUID,
    member_user_id: UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> MessageResponse:
    """Remove a member from an open team (leader, self, or admin)."""
    service = TeamService(session)
    remaining_team = await service.remove_member(
        team_id=team_id,
        user_id=member_user_id,
        requesting_user_id=user.id,
    )
    await session.commit()
    if remaining_team is None:
        return MessageResponse(message="Last member removed; team deleted.")
    return MessageResponse(message="Member removed from team.")


# ============================================================
# Paper / Abstract submission endpoints
# ============================================================


_ABSTRACT_EXTS = {".doc", ".docx", ".pdf"}
_ABSTRACT_MIMES = {
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",
    "",
}
_ABSTRACT_MAX_BYTES = 10 * 1024 * 1024  # 10 MB

_PRESENTATION_EXTS = {".ppt", ".pptx"}
_PRESENTATION_MIMES = {
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/octet-stream",
    "",
}
_PRESENTATION_MAX_BYTES = 25 * 1024 * 1024  # 25 MB


def _sanitize_filename(name: str, fallback_ext: str) -> str:
    base = Path(name or f"file{fallback_ext}").name
    clean = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    if not clean:
        clean = f"document{fallback_ext}"
    return clean[:120]


async def _store_paper_file(
    *,
    event_id: UUID,
    team_id: UUID,
    kind: str,
    upload: UploadFile,
    allowed_exts: set[str],
    allowed_mimes: set[str],
    max_bytes: int,
    label: str,
) -> str:
    filename = upload.filename or ""
    ext = Path(filename).suffix.lower()
    if ext not in allowed_exts:
        exts_str = ", ".join(sorted(allowed_exts))
        raise DomainError(
            INVALID_INPUT,
            f"Unsupported {label} file format. Allowed formats: {exts_str}.",
        )
    ctype = (upload.content_type or "").lower().split(";", 1)[0].strip()
    if ctype not in allowed_mimes:
        exts_str = ", ".join(sorted(allowed_exts))
        raise DomainError(
            INVALID_INPUT,
            f"Unsupported {label} MIME type ({ctype}). Allowed formats: {exts_str}.",
        )

    body = await read_upload_limited(file, max_bytes)
    if not matches_file_magic(body, ext):
        exts_str = ", ".join(sorted(allowed_exts))
        raise DomainError(
            INVALID_INPUT,
            f"File content does not match a valid {label} format ({exts_str}).",
        )

    safe_name = f"{uuid4().hex[:12]}_{safe_filename(filename, ext)}"
    key = storage.paper_key(str(event_id), str(team_id), kind, safe_name)

    if settings.storage_provider == "r2":
        public = await storage.upload(
            key,
            body,
            content_type=ctype or "application/octet-stream",
        )
        # Store public URL if configured, otherwise store the storage key so
        # presigned URLs are generated dynamically on read (never expire in DB).
        return public or key

    base_dir = Path(settings.storage_local_root).resolve()
    target = (base_dir / key).resolve()
    if not target.is_relative_to(base_dir):
        raise DomainError(INVALID_INPUT, "Invalid storage path.")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(body)
    return key


class AbstractUploadRequest(BaseModel):
    """Body for POST /api/teams/{team_id}/paper/abstract."""

    abstract_url: str = Field(min_length=1, max_length=500)


class PresentationUploadRequest(BaseModel):
    """Body for POST /api/teams/{team_id}/paper/presentation."""

    presentation_url: str = Field(min_length=1, max_length=500)


@router.get("/{team_id}/paper", response_model=PaperSubmissionRead)
async def get_team_paper(
    team_id: UUID,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> PaperSubmissionRead:
    """Fetch the paper submission record for a team.

    Allowed for team members/leader or admins/coordinators.
    Auto-creates the record if the team is LOCKED on a document-submission event.
    """
    team_repo = TeamRepository(session)
    team = await team_repo.get_with_members(team_id)
    if team is None:
        raise DomainError(TEAM_NOT_FOUND, "Team not found.")

    is_admin = user.role in (Role.ADMIN.value, Role.COORDINATOR.value)
    member_user_ids = {reg.user_id for reg in team.members} | {team.leader_user_id}
    if not is_admin and user.id not in member_user_ids:
        raise DomainError(FORBIDDEN, "You are not a member of this team.")

    service = PaperSubmissionService(session)
    submission = await service.get_for_team(team_id)
    await session.commit()
    submission = await service.get_for_team(team_id)
    return await serialize_submission(submission)


@router.post(
    "/{team_id}/paper/abstract/upload",
    response_model=PaperSubmissionRead,
)
async def upload_abstract_file(
    team_id: UUID,
    user: CurrentUser,
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_session),
) -> PaperSubmissionRead:
    """Upload an abstract document (.doc, .docx, .pdf). Team leader or admin only."""
    team_repo = TeamRepository(session)
    team = await team_repo.get(team_id)
    if team is None:
        raise DomainError(TEAM_NOT_FOUND, "Team not found.")

    is_admin = user.role == Role.ADMIN.value
    acting_user_id = team.leader_user_id if is_admin else user.id
    if team.leader_user_id != acting_user_id:
        raise DomainError(UNAUTHORIZED, "Only the team leader can upload documents.")

    service = PaperSubmissionService(session)
    submission = await service.get_for_team(team_id)
    if submission.abstract_deadline is not None:
        now = datetime.now(submission.abstract_deadline.tzinfo or timezone.utc)
        if now > submission.abstract_deadline:
            raise DomainError(
                DEADLINE_PASSED,
                "The abstract submission deadline has passed.",
            )

    stored = await _store_paper_file(
        event_id=team.event_id,
        team_id=team.id,
        kind="abstract",
        upload=file,
        allowed_exts=_ABSTRACT_EXTS,
        allowed_mimes=_ABSTRACT_MIMES,
        max_bytes=_ABSTRACT_MAX_BYTES,
        label="abstract",
    )
    updated = await service.upload_abstract(
        team_id=team_id,
        acting_user_id=acting_user_id,
        abstract_url=stored,
    )
    await session.commit()
    updated = await service.get_for_team(team_id)
    return await serialize_submission(updated)


@router.post(
    "/{team_id}/paper/abstract",
    response_model=PaperSubmissionRead,
)
async def upload_abstract(
    team_id: UUID,
    payload: AbstractUploadRequest,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> PaperSubmissionRead:
    """Record an abstract URL for a team. Team leader or admin only."""
    team_repo = TeamRepository(session)
    team = await team_repo.get(team_id)
    if team is None:
        raise DomainError(TEAM_NOT_FOUND, "Team not found.")

    is_admin = user.role == Role.ADMIN.value
    acting_user_id = team.leader_user_id if is_admin else user.id

    safe_url = validate_safe_href(payload.abstract_url, allow_relative=False)
    if not safe_url:
        raise DomainError(INVALID_INPUT, "Provide a valid http(s):// abstract URL.")

    service = PaperSubmissionService(session)
    await service.upload_abstract(
        team_id=team_id,
        acting_user_id=acting_user_id,
        abstract_url=safe_url,
    )
    await session.commit()
    submission = await service.get_for_team(team_id)
    return await serialize_submission(submission)


@router.post(
    "/{team_id}/paper/presentation/upload",
    response_model=PaperSubmissionRead,
)
async def upload_presentation_file(
    team_id: UUID,
    user: CurrentUser,
    file: UploadFile = File(...),
    session: AsyncSession = Depends(get_session),
) -> PaperSubmissionRead:
    """Upload a presentation file (.ppt, .pptx). Selected team leader or admin only."""
    team_repo = TeamRepository(session)
    team = await team_repo.get(team_id)
    if team is None:
        raise DomainError(TEAM_NOT_FOUND, "Team not found.")

    is_admin = user.role == Role.ADMIN.value
    acting_user_id = team.leader_user_id if is_admin else user.id
    if team.leader_user_id != acting_user_id:
        raise DomainError(UNAUTHORIZED, "Only the team leader can upload documents.")

    service = PaperSubmissionService(session)
    submission = await service.get_for_team(team_id)
    if submission.selection_status != PaperSelectionStatus.SELECTED.value:
        raise DomainError(
            NOT_SELECTED,
            "Your team must be selected before uploading a presentation.",
        )
    if submission.presentation_deadline is not None:
        now = datetime.now(submission.presentation_deadline.tzinfo or timezone.utc)
        if now > submission.presentation_deadline:
            raise DomainError(
                DEADLINE_PASSED,
                "The presentation submission deadline has passed.",
            )

    stored = await _store_paper_file(
        event_id=team.event_id,
        team_id=team.id,
        kind="presentation",
        upload=file,
        allowed_exts=_PRESENTATION_EXTS,
        allowed_mimes=_PRESENTATION_MIMES,
        max_bytes=_PRESENTATION_MAX_BYTES,
        label="presentation",
    )
    await service.upload_presentation(
        team_id=team_id,
        acting_user_id=acting_user_id,
        presentation_url=stored,
    )
    await session.commit()
    submission = await service.get_for_team(team_id)
    return await serialize_submission(submission)


@router.post(
    "/{team_id}/paper/presentation",
    response_model=PaperSubmissionRead,
)
async def upload_presentation(
    team_id: UUID,
    payload: PresentationUploadRequest,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> PaperSubmissionRead:
    """Record a presentation URL for a team. Selected team leader or admin only."""
    team_repo = TeamRepository(session)
    team = await team_repo.get(team_id)
    if team is None:
        raise DomainError(TEAM_NOT_FOUND, "Team not found.")

    is_admin = user.role == Role.ADMIN.value
    acting_user_id = team.leader_user_id if is_admin else user.id

    safe_url = validate_safe_href(payload.presentation_url, allow_relative=False)
    if not safe_url:
        raise DomainError(INVALID_INPUT, "Provide a valid http(s):// presentation URL.")

    service = PaperSubmissionService(session)
    await service.upload_presentation(
        team_id=team_id,
        acting_user_id=acting_user_id,
        presentation_url=safe_url,
    )
    await session.commit()
    submission = await service.get_for_team(team_id)
    return await serialize_submission(submission)