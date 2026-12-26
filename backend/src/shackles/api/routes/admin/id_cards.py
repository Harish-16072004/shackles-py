"""Admin ID card PDF export — real A3 composition."""

from pathlib import Path
from io import BytesIO

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentAdmin
from shackles.config import settings
from shackles.db.session import get_session
from shackles.models.payment import Payment
from shackles.models.user import User
from shackles.services import storage
from shackles.services.id_cards import build_a3_pdf, compose_card
from shackles.services.qr import encode_qr_payload, generate_qr_image


router = APIRouter(prefix="/id-cards", tags=["admin-id-cards"])


_VALID_TYPES = {"GENERAL", "WORKSHOP", "COMBO", "ALL"}


@router.get("/counts")
async def id_card_counts(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Count eligible participants (verified payment + Shackles ID) per pass type."""
    base_filter = (
        User.shackles_id.isnot(None),
        User.payment.has((Payment.status == "VERIFIED") & (Payment.year == settings.active_year)),
    )
    total = await session.scalar(select(func.count()).select_from(User).where(*base_filter)) or 0
    general = await session.scalar(
        select(func.count()).select_from(User).where(*base_filter, User.registration_type == "GENERAL")
    ) or 0
    workshop = await session.scalar(
        select(func.count()).select_from(User).where(*base_filter, User.registration_type == "WORKSHOP")
    ) or 0
    combo = await session.scalar(
        select(func.count()).select_from(User).where(*base_filter, User.registration_type == "COMBO")
    ) or 0
    return {"ALL": total, "GENERAL": general, "WORKSHOP": workshop, "COMBO": combo}


@router.get("/{reg_type}")
async def export_id_cards(
    reg_type: str,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> StreamingResponse:
    """Generate an A3 PDF of ID cards.

    Args:
        reg_type: 'GENERAL', 'WORKSHOP', 'COMBO', or 'ALL'.

    Cards are laid out 4x4 per A3 page. Each card includes the user's
    Shackles ID and QR code (loaded from local storage).
    """
    reg_type_upper = reg_type.upper()
    if reg_type_upper not in _VALID_TYPES:
        from shackles.errors import INVALID_INPUT, DomainError

        raise DomainError(
            INVALID_INPUT,
            f"Invalid registration type: {reg_type}",
        )

    stmt = (
        select(User)
        .where(
            User.shackles_id.isnot(None),
            User.payment.has((Payment.status == "VERIFIED") & (Payment.year == settings.active_year)),
        )
        .order_by(User.shackles_id.asc())
    )
    if reg_type_upper != "ALL":
        stmt = stmt.where(User.registration_type == reg_type_upper)

    result = await session.execute(stmt)
    users = result.scalars().all()

    if not users:
        from shackles.errors import NOT_FOUND, DomainError

        raise DomainError(NOT_FOUND, "No eligible participants found.")

    # Compose one card per user (supports R2, local disk, and direct QR generation fallback)
    storage_root = Path(settings.storage_local_root).resolve()
    cards = []
    for user in users:
        qr_bytes: bytes | None = None
        if user.qr_path:
            if settings.storage_provider == "r2":
                try:
                    qr_bytes = await storage.download(user.qr_path)
                except Exception:
                    qr_bytes = None
            else:
                qr_absolute = (storage_root / user.qr_path).resolve()
                if qr_absolute.is_relative_to(storage_root) and qr_absolute.is_file():
                    qr_bytes = qr_absolute.read_bytes()
        if qr_bytes is None and user.qr_token and user.shackles_id:
            payload = encode_qr_payload(user.qr_token, user.shackles_id, settings.active_year)
            qr_bytes = generate_qr_image(payload)

        card = compose_card(user.shackles_id or "", qr_bytes)
        cards.append(card)

    pdf_bytes = build_a3_pdf(cards, title=f"{reg_type_upper} ID Cards")

    filename = (
        f"id-cards-{reg_type_upper.lower()}-{settings.active_year}.pdf"
    )
    return StreamingResponse(
        BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )