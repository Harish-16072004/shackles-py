"""Contact form submission."""

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import OptionalUser
from shackles.db.session import get_session
from shackles.models.contact_message import ContactMessage
from shackles.schemas.common import MessageResponse
from shackles.schemas.contact_message import ContactMessageCreate
from shackles.services.rate_limit import LIMIT_CONTACT, limiter


router = APIRouter(tags=["contact"])


@router.post("/contact", response_model=MessageResponse, status_code=201)
@limiter.limit(LIMIT_CONTACT)
async def submit_contact_form(
    request: Request,
    response: Response,
    payload: ContactMessageCreate,
    user: OptionalUser,
    session: AsyncSession = Depends(get_session),
) -> MessageResponse:
    """Submit a contact form. Works for logged-in and anonymous users."""
    msg = ContactMessage(
        name=payload.name,
        email=payload.email,
        mobile=payload.mobile,
        message=payload.message,
        user_id=user.id if user else None,
    )
    session.add(msg)
    await session.flush()
    await session.commit()
    return MessageResponse(message="Your message has been received.")