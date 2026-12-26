"""Authorized file proxy routes for payment proofs and paper submissions."""

from pathlib import Path
import posixpath
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentAdmin, CurrentUser
from shackles.config import settings
from shackles.db.session import get_session
from shackles.models.enums import Role
from shackles.repositories.team_repo import TeamRepository
from shackles.services import storage

router = APIRouter(prefix="/files", tags=["files"])


def _normalize_rel_path(raw: str) -> str:
    if not raw or "\\" in raw or "\x00" in raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file path.",
        )
    parts = [p for p in raw.split("/") if p]
    if not parts or any(p in (".", "..") for p in parts):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file path.",
        )
    normalized = posixpath.normpath("/".join(parts))
    if normalized.startswith("/") or normalized.startswith(".."):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file path.",
        )
    return normalized


def _safe_resolve(base_subdir: str, rel_path: str) -> Path:
    normalized = _normalize_rel_path(rel_path)
    root = (Path(settings.storage_local_root) / base_subdir).resolve()
    target = (root / normalized).resolve()
    if not target.is_relative_to(root):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid file path.",
        )
    if not target.exists() or not target.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found.",
        )
    return target


@router.get("/payment-proof/{file_path:path}")
async def get_payment_proof(file_path: str, admin: CurrentAdmin):
    """Serve a private payment proof file to authenticated administrators."""
    normalized = _normalize_rel_path(file_path)
    if settings.storage_provider == "r2":
        key = f"payment-proofs/{normalized}"
        url = await storage.presigned_url(key, expires=3600)
        return RedirectResponse(url=url)
    target = _safe_resolve("payment-proofs", normalized)
    return FileResponse(target)


@router.get("/paper-submission/{file_path:path}")
async def get_paper_submission(
    file_path: str,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
):
    """Serve a private paper submission file to staff/admin or owning team members."""
    normalized = _normalize_rel_path(file_path)
    is_staff = user.role in (Role.ADMIN.value, Role.COORDINATOR.value, Role.VOLUNTEER.value)
    if not is_staff:
        # Strict path format: {event_id}/{team_id}/{kind}/{filename}
        parts = normalized.split("/")
        allowed = False
        if len(parts) >= 4:
            try:
                event_id = UUID(parts[0])
                team_id = UUID(parts[1])
                team = await TeamRepository(session).get_with_members(team_id)
                if team is not None and team.event_id == event_id:
                    member_ids = {reg.user_id for reg in team.members} | {team.leader_user_id}
                    allowed = user.id in member_ids
            except ValueError:
                allowed = False
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to access this submission file.",
            )

    if settings.storage_provider == "r2":
        key = f"paper-submissions/{normalized}"
        url = await storage.presigned_url(key, expires=3600)
        return RedirectResponse(url=url)

    target = _safe_resolve("paper-submissions", normalized)
    return FileResponse(target)
