"""PaperSubmissionService — abstract → selection → presentation."""

from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from shackles.config import settings
from shackles.errors import (
    DEADLINE_PASSED,
    INVALID_INPUT,
    NOT_SELECTED,
    SUBMISSION_NOT_FOUND,
    DomainError,
)
from shackles.models.enums import PaperSelectionStatus, TeamMemberRole, TeamStatus
from shackles.models.paper_submission import PaperSubmission
from shackles.repositories.event_repo import EventRepository
from shackles.repositories.paper_submission_repo import (
    PaperSubmissionRepository,
)
from shackles.repositories.team_repo import TeamRepository
from shackles.repositories.user_repo import UserRepository
from shackles.schemas.paper_submission import (
    DeadlineUpdate,
    PaperSelectionUpdate,
    PaperSubmissionRead,
)
from shackles.services import storage
from shackles.services.notifications import (
    notify_paper_selection_result,
)


def _format_deadline(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    return dt.strftime("%d %b %Y, %I:%M %p %Z").strip()


def extract_paper_storage_key(
    stored_value: str | None,
    *,
    expected_event_id: UUID | None = None,
    expected_team_id: UUID | None = None,
) -> str | None:
    """Extract and validate a relative ``paper-submissions/...`` key."""
    if not stored_value:
        return None
    val = stored_value.strip()
    if "\\" in val or "\x00" in val or ".." in val:
        return None
    key: str | None = None
    if val.startswith("paper-submissions/"):
        key = val
    elif "/api/files/paper-submission/" in val:
        key = "paper-submissions/" + val.split("/api/files/paper-submission/", 1)[1].lstrip("/")
    elif "/static/paper-submissions/" in val:
        key = "paper-submissions/" + val.split("/static/paper-submissions/", 1)[1].lstrip("/")
    if key is None:
        return None
    parts = key.split("/")
    if len(parts) < 4 or any(p in ("", ".", "..") for p in parts):
        return None
    if expected_event_id is not None and parts[1] != str(expected_event_id):
        return None
    if expected_team_id is not None and parts[2] != str(expected_team_id):
        return None
    return key


def _extract_filename(stored_value: str | None) -> str | None:
    if not stored_value:
        return None
    key = extract_paper_storage_key(stored_value)
    path_part = key if key else urlparse(stored_value).path
    name = Path(path_part).name
    if not name:
        return None
    # Strip leading "{12-hex}_" prefix if we generated it
    if len(name) > 13 and name[12] == "_":
        try:
            int(name[:12], 16)
            return name[13:]
        except ValueError:
            pass
    return name


async def _resolve_download_url(
    stored_value: str | None,
    *,
    event_id: UUID | None = None,
    team_id: UUID | None = None,
) -> str | None:
    if not stored_value:
        return None
    key = extract_paper_storage_key(
        stored_value,
        expected_event_id=event_id,
        expected_team_id=team_id,
    )
    if key and settings.storage_provider == "r2":
        public = storage.public_url(key)
        if public:
            return public
        try:
            return await storage.presigned_url(key, expires=3600)
        except Exception:
            rel_key = key.removeprefix("paper-submissions/")
            return f"{settings.public_app_url}/api/files/paper-submission/{rel_key}"
    if key:
        rel_key = key.removeprefix("paper-submissions/")
        return f"{settings.public_app_url}/api/files/paper-submission/{rel_key}"
    from shackles.services.security import is_safe_href
    if is_safe_href(stored_value, allow_relative=False):
        return stored_value
    return None


async def serialize_submission(submission: PaperSubmission) -> PaperSubmissionRead:
    """Serialize a PaperSubmission with team, leader, event, and signed URLs."""
    team = submission.__dict__.get("team")
    event = submission.__dict__.get("event")

    leader_user = None
    leader_user_id = team.leader_user_id if team else None
    if team is not None:
        members = team.__dict__.get("members") or []
        for reg in members:
            if reg.user_id == team.leader_user_id or reg.member_role == TeamMemberRole.LEADER.value:
                leader_user = reg.__dict__.get("user")
                if leader_user is not None:
                    break

    leader_name = (
        f"{leader_user.first_name} {leader_user.last_name}".strip()
        if leader_user is not None
        else None
    )
    leader_email = (
        leader_user.email
        if leader_user is not None
        else (team.leader_contact_email_snapshot if team else None)
    )
    leader_phone = (
        leader_user.phone
        if leader_user is not None
        else (team.leader_contact_phone_snapshot if team else None)
    )

    abstract_dl = await _resolve_download_url(
        submission.abstract_url,
        event_id=submission.event_id,
        team_id=submission.team_id,
    )
    presentation_dl = await _resolve_download_url(
        submission.presentation_url,
        event_id=submission.event_id,
        team_id=submission.team_id,
    )

    return PaperSubmissionRead(
        id=submission.id,
        team_id=submission.team_id,
        event_id=submission.event_id,
        team_name=team.name if team else None,
        team_code=team.team_code if team else None,
        leader_user_id=leader_user_id,
        leader_name=leader_name,
        leader_email=leader_email,
        leader_phone=leader_phone,
        event_name=event.name if event else None,
        abstract_url=abstract_dl or submission.abstract_url,
        abstract_file_name=_extract_filename(submission.abstract_url),
        abstract_download_url=abstract_dl,
        abstract_deadline=submission.abstract_deadline,
        abstract_submitted_at=submission.abstract_submitted_at,
        selection_status=submission.selection_status,  # type: ignore[arg-type]
        selected_at=submission.selected_at,
        selected_by=submission.selected_by,
        selection_note=submission.selection_note,
        result_notified_at=submission.result_notified_at,
        presentation_url=presentation_dl or submission.presentation_url,
        presentation_file_name=_extract_filename(submission.presentation_url),
        presentation_download_url=presentation_dl,
        presentation_deadline=submission.presentation_deadline,
        presentation_submitted_at=submission.presentation_submitted_at,
        created_at=submission.created_at,
        updated_at=submission.updated_at,
    )


class PaperSubmissionService:
    """The two-phase paper pipeline."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.papers = PaperSubmissionRepository(session)
        self.events = EventRepository(session)
        self.teams = TeamRepository(session)
        self.users = UserRepository(session)

    # ========================================================
    # Read & auto-create for locked teams
    # ========================================================

    async def get_for_team(self, team_id: UUID):
        """Fetch a team's submission, auto-creating if team is LOCKED on a document event."""
        submission = await self.papers.get_by_team_id(team_id)
        if submission is not None:
            return submission

        team = await self.teams.get(team_id)
        if team is not None and team.status == TeamStatus.LOCKED.value:
            event = await self.events.get(team.event_id)
            if event is not None and event.requires_document_submission:
                await self.papers.get_or_create_for_team(
                    team_id=team.id,
                    event_id=event.id,
                    abstract_deadline=event.submission_deadline,
                )
                return await self.papers.get_by_team_id_or_raise(team_id)

        raise DomainError(
            SUBMISSION_NOT_FOUND,
            "No paper submission record for this team.",
            {"team_id": str(team_id)},
        )

    async def ensure_locked_teams_have_submissions(self, event_id: UUID) -> None:
        """Ensure every LOCKED team for a document-submission event has a submission row."""
        event = await self.events.get(event_id)
        if event is None or not event.requires_document_submission:
            return
        locked_teams = await self.teams.list_locked_for_event(event_id)
        for team in locked_teams:
            sub = await self.papers.get_or_create_for_team(
                team_id=team.id,
                event_id=event.id,
                abstract_deadline=event.submission_deadline,
            )
            if sub.abstract_deadline is None and event.submission_deadline is not None:
                sub.abstract_deadline = event.submission_deadline
                await self.session.flush()

    async def list_for_event(self, event_id: UUID):
        """List all submissions for an event (auto-creating missing rows for locked teams)."""
        await self.ensure_locked_teams_have_submissions(event_id)
        return await self.papers.list_for_event(event_id)

    # ========================================================
    # Phase 1 — Abstract
    # ========================================================

    async def upload_abstract(
        self,
        *,
        team_id: UUID,
        acting_user_id: UUID,
        abstract_url: str,
    ):
        """Record an abstract upload.

        Authorization: only the team leader may upload.
        """
        team = await self.teams.get(team_id)
        if team is None:
            raise DomainError("TEAM_NOT_FOUND", "Team not found.")

        if team.leader_user_id != acting_user_id:
            raise DomainError(
                "UNAUTHORIZED",
                "Only the team leader can upload documents.",
            )
        if team.status != TeamStatus.LOCKED.value:
            raise DomainError(
                INVALID_INPUT,
                "Please lock your team before uploading an abstract.",
            )

        submission = await self.get_for_team(team_id)

        # Deadline enforcement
        if submission.abstract_deadline is not None:
            now = datetime.now(submission.abstract_deadline.tzinfo or timezone.utc)
            if now > submission.abstract_deadline:
                raise DomainError(
                    DEADLINE_PASSED,
                    "The abstract submission deadline has passed.",
                )

        await self.papers.set_abstract(team_id, abstract_url)
        return await self.papers.get_by_team_id_or_raise(team_id)

    # ========================================================
    # Phase 2 — Selection (admin)
    # ========================================================

    async def _send_result_emails_for_submission(
        self,
        submission: PaperSubmission,
        event_name: str,
    ) -> int:
        team = submission.team
        members = await self._get_team_members(team.id)
        leader_user = next(
            (m for m in members if m.id == team.leader_user_id),
            None,
        )
        leader_name = (
            f"{leader_user.first_name} {leader_user.last_name}".strip()
            if leader_user is not None
            else None
        )
        submission_url = (
            f"{settings.frontend_url.rstrip('/')}/submit-abstract/{team.id}"
        )
        deadline_str = _format_deadline(submission.presentation_deadline)

        sent = 0
        for member in members:
            is_leader = member.id == team.leader_user_id
            await notify_paper_selection_result(
                member_email=member.email,
                member_name=f"{member.first_name} {member.last_name}".strip(),
                team_name=team.name,
                event_name=event_name,
                selection_status=submission.selection_status,
                selection_note=submission.selection_note,
                presentation_deadline=deadline_str,
                is_leader=is_leader,
                leader_name=leader_name,
                submission_url=submission_url if is_leader else None,
            )
            sent += 1

        await self.papers.mark_result_notified(submission)
        return sent

    async def set_selection(
        self,
        team_id: UUID,
        data: PaperSelectionUpdate,
        *,
        admin_id: UUID,
    ):
        """Set the selection status for one team and optionally notify members."""
        await self.papers.set_selection(
            team_id=team_id,
            status=data.status,
            selected_by=str(admin_id),
            selection_note=data.selection_note,
            presentation_deadline=data.presentation_deadline,
        )
        submission = await self.papers.get_by_team_id_or_raise(team_id)

        if data.notify and submission.selection_status != PaperSelectionStatus.PENDING.value:
            event = await self.events.get(submission.event_id)
            event_name = event.name if event else "Event"
            await self._send_result_emails_for_submission(submission, event_name)
            submission = await self.papers.get_by_team_id_or_raise(team_id)

        return submission

    async def publish_selection_results(
        self,
        event_id: UUID,
        *,
        admin_id: UUID,
        resend: bool = False,
    ) -> dict:
        """Notify SELECTED / REJECTED teams (skipping already-notified unless resend=True)."""
        event = await self.events.get(event_id)
        if event is None:
            raise DomainError("EVENT_NOT_FOUND", "Event not found.")

        submissions = await self.papers.list_for_event(event_id)

        teams_notified = 0
        emails_queued = 0
        for submission in submissions:
            if submission.selection_status == PaperSelectionStatus.PENDING.value:
                continue
            if not resend and submission.result_notified_at is not None:
                continue
            sent = await self._send_result_emails_for_submission(
                submission, event.name
            )
            teams_notified += 1
            emails_queued += sent

        return {"teams_notified": teams_notified, "emails_queued": emails_queued}

    # ========================================================
    # Phase 3 — Presentation
    # ========================================================

    async def upload_presentation(
        self,
        *,
        team_id: UUID,
        acting_user_id: UUID,
        presentation_url: str,
    ):
        """Record a presentation upload. Only for SELECTED teams."""
        team = await self.teams.get(team_id)
        if team is None:
            raise DomainError("TEAM_NOT_FOUND", "Team not found.")

        if team.leader_user_id != acting_user_id:
            raise DomainError(
                "UNAUTHORIZED",
                "Only the team leader can upload documents.",
            )
        if team.status != TeamStatus.LOCKED.value:
            raise DomainError(
                INVALID_INPUT,
                "Please lock your team before uploading an abstract.",
            )

        submission = await self.get_for_team(team_id)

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

        await self.papers.set_presentation(team_id, presentation_url)
        return await self.papers.get_by_team_id_or_raise(team_id)

    # ========================================================
    # Deadlines (admin)
    # ========================================================

    async def set_abstract_deadline(
        self,
        event_id: UUID,
        data: DeadlineUpdate,
    ) -> int:
        """Set the abstract deadline on the event and all its submissions."""
        event = await self.events.get(event_id)
        if event is not None:
            event.submission_deadline = data.deadline
            await self.session.flush()
        return await self.papers.set_abstract_deadline_for_event(
            event_id, data.deadline
        )

    async def set_presentation_deadline(
        self,
        event_id: UUID,
        data: DeadlineUpdate,
    ) -> int:
        """Set the presentation deadline for selected teams only."""
        return await self.papers.set_presentation_deadline_for_event(
            event_id, data.deadline
        )

    # ========================================================
    # Stats
    # ========================================================

    async def get_stats(self, event_id: UUID) -> dict:
        """Return submission counts for the admin dashboard."""
        return {
            "total": await self.papers.count_for_event(event_id),
            "abstracts_submitted": await self.papers.count_abstracts_submitted(event_id),
            "selected": await self.papers.count_by_status(
                event_id, PaperSelectionStatus.SELECTED
            ),
            "rejected": await self.papers.count_by_status(
                event_id, PaperSelectionStatus.REJECTED
            ),
            "presentations_submitted": await self.papers.count_presentations_submitted(
                event_id
            ),
        }

    # ========================================================
    # Private
    # ========================================================

    async def _get_team_members(self, team_id: UUID):
        from shackles.repositories.event_registration_repo import (
            EventRegistrationRepository,
        )
        reg_repo = EventRegistrationRepository(self.session)
        regs = await reg_repo.list_by_team(team_id)
        return [reg.user for reg in regs if reg.user is not None]