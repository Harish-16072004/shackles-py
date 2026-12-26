"""Admin routes for viewing and managing contact messages."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentAdmin
from shackles.db.session import get_session
from shackles.errors import NOT_FOUND, DomainError
from shackles.repositories.contact_message_repo import ContactMessageRepository
from shackles.schemas.common import MessageResponse
from shackles.schemas.contact_message import ContactMessageRead


router = APIRouter(prefix="/messages", tags=["admin-messages"])


@router.get("", response_model=list[ContactMessageRead])
async def list_messages(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    q: str | None = Query(default=None, min_length=1, max_length=200),
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[ContactMessageRead]:
    """List recent contact messages with optional search.

    When `q` is provided, searches by sender name, email, or body text.
    """
    repo = ContactMessageRepository(session)
    if q:
        rows = await repo.search(q, limit=limit, offset=offset)
    else:
        rows = await repo.list_recent(limit=limit, offset=offset)
    return [ContactMessageRead.model_validate(m) for m in rows]


@router.get("/{message_id}", response_model=ContactMessageRead)
async def get_message(
    message_id: UUID,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> ContactMessageRead:
    """Fetch a single contact message by ID."""
    repo = ContactMessageRepository(session)
    msg = await repo.get(message_id)
    if msg is None:
        raise DomainError(NOT_FOUND, "Message not found.")
    return ContactMessageRead.model_validate(msg)


@router.delete("/{message_id}", response_model=MessageResponse)
async def delete_message(
    message_id: UUID,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> MessageResponse:
    """Delete a contact message."""
    repo = ContactMessageRepository(session)
    deleted = await repo.delete(message_id)
    if not deleted:
        raise DomainError(NOT_FOUND, "Message not found.")
    await session.commit()
    return MessageResponse(message="Message deleted.")
