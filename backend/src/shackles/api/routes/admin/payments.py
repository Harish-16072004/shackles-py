"""Admin payment verification and queue routes.

On APPROVE, allocates a Shackles ID + QR token and generates the QR
image in-process, saves it, updates the user record, and dispatches
the payment-verified email.

Also exposes a list endpoint for the verification queue and a QR
regeneration endpoint so admins can re-trigger generation if needed.
"""

import logging
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from shackles.api.deps import CurrentAdmin
from shackles.config import settings
from shackles.db.session import get_session
from shackles.errors import (
    INVALID_INPUT,
    NOT_FOUND,
    DomainError,
)
from shackles.models.enums import PaymentStatus
from shackles.models.payment import Payment
from shackles.repositories.payment_repo import PaymentRepository
from shackles.repositories.user_repo import UserRepository
from shackles.schemas.payment import PaymentRead, PaymentVerify
from shackles.services import storage
from shackles.services.audit import record_audit_log
from shackles.services.notifications import notify_payment_verified
from shackles.services.payment_service import PaymentService
from shackles.services.tasks import generate_qr_for_user


logger = logging.getLogger(__name__)

router = APIRouter(prefix="/payments", tags=["admin-payments"])


# ============================================================
# List payments queue
# ============================================================

@router.get("/summary")
async def payments_summary(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Counts by payment status for /admin/payments header pills."""
    pending = await session.scalar(
        select(func.count()).select_from(Payment).where(Payment.status == PaymentStatus.PENDING.value)
    ) or 0
    verified = await session.scalar(
        select(func.count()).select_from(Payment).where(Payment.status == PaymentStatus.VERIFIED.value)
    ) or 0
    rejected = await session.scalar(
        select(func.count()).select_from(Payment).where(Payment.status == PaymentStatus.REJECTED.value)
    ) or 0
    return {"pending": pending, "verified": verified, "rejected": rejected}


@router.get("")
async def list_payments(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    status: PaymentStatus | None = Query(default=None),
    capture_source: str | None = Query(default=None),
    year: int | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[dict]:
    """List payment records enriched with user details."""
    stmt = select(Payment).options(selectinload(Payment.user)).order_by(Payment.created_at.desc())
    if capture_source:
        stmt = stmt.where(Payment.capture_source == capture_source.upper())
    if status is not None:
        stmt = stmt.where(Payment.status == status.value)
    if year is not None:
        stmt = stmt.where(Payment.year == year)
    stmt = stmt.offset(offset).limit(limit)
    rows = (await session.execute(stmt)).scalars().all()

    out = []
    for p in rows:
        data = PaymentRead.model_validate(p).model_dump(mode="json")
        if p.proof_path and settings.storage_provider == "r2":
            try:
                data["proof_url"] = await storage.presigned_url(p.proof_path, expires=3600)
            except Exception:
                pass
        u = p.user
        data["user"] = (
            {
                "id": str(u.id),
                "first_name": u.first_name,
                "last_name": u.last_name,
                "email": u.email,
                "phone": u.phone,
                "college_name": u.college_name,
                "department": u.department,
                "year_of_study": u.year_of_study,
                "registration_type": u.registration_type,
                "shackles_id": u.shackles_id,
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
            if u
            else None
        )
        out.append(data)
    return out


# ============================================================
# Verify / reject
# ============================================================

@router.post("/{user_id}/verify", response_model=PaymentRead)
async def verify_payment(
    user_id: UUID,
    payload: PaymentVerify,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> PaymentRead:
    """Approve or reject a user's payment.

    On APPROVE:
      1. Allocates a Shackles ID and QR token
      2. Commits the transaction
      3. Generates the QR image in-process (and sends the verification
         email with the QR image URL; if generation fails, falls back
         to sending a plain verification notification).
    """
    service = PaymentService(session)

    if payload.action == "APPROVE":
        _, qr_data = await service.verify(user_id, payload, admin_id=admin.id)
        payment = await service.get_by_user_id(user_id)
        await record_audit_log(
            session,
            action="PAYMENT_VERIFIED",
            actor=admin,
            target=str(user_id),
            details={"shackles_id": qr_data["shackles_id"], "txn": payment.transaction_id},
        )
        await session.commit()

        qr_result = await generate_qr_for_user(
            user_id=qr_data["user_id"],
            qr_token=qr_data["qr_token"],
            shackles_id=qr_data["shackles_id"],
            year=qr_data["year"],
        )
        if qr_result is None:
            logger.warning(
                "[payments.verify] QR generation failed for user=%s. "
                "Use POST /api/admin/payments/%s/regenerate-qr to retry.",
                user_id,
                user_id,
            )
            await notify_payment_verified(
                user_email=qr_data["user_email"],
                user_name=qr_data["user_name"],
                shackles_id=qr_data["shackles_id"],
                package_type=qr_data["package_type"],
                year=qr_data["year"],
                qr_image_url=None,
            )
    else:
        payment = await service.reject(user_id, payload, admin_id=admin.id)
        await record_audit_log(
            session,
            action="PAYMENT_REJECTED",
            actor=admin,
            target=str(user_id),
            details={"reason": payload.rejection_reason, "txn": payment.transaction_id},
        )
        await session.commit()

    await session.refresh(payment)
    return PaymentRead.model_validate(payment)


# ============================================================
# Regenerate QR
# ============================================================

@router.post("/{user_id}/regenerate-qr")
async def regenerate_qr(
    user_id: UUID,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Re-enqueue a QR generation job for a verified user."""
    user = await UserRepository(session).get(user_id)
    if user is None:
        raise DomainError(NOT_FOUND, "User not found.")

    service = PaymentService(session)
    payment = await service.get_by_user_id(user_id)
    if payment is None:
        raise DomainError(NOT_FOUND, "Payment not found for this user.")

    if payment.status != "VERIFIED":
        raise DomainError(
            INVALID_INPUT,
            f"Cannot regenerate QR — payment status is {payment.status}.",
        )

    if not user.shackles_id or not user.qr_token:
        raise DomainError(
            INVALID_INPUT,
            "User is missing shackles_id or qr_token. "
            "Verify the payment first.",
        )

    qr_result = await generate_qr_for_user(
        user_id=str(user.id),
        qr_token=user.qr_token,
        shackles_id=user.shackles_id,
        year=settings.active_year,
    )

    if qr_result is None:
        raise DomainError(
            "INTERNAL_ERROR",
            "Failed to generate QR code.",
        )

    return {
        "qr_url": qr_result["url"],
        "user_id": str(user.id),
        "message": "QR code generated.",
    }


# ============================================================
# Read
# ============================================================

@router.get("/{user_id}", response_model=PaymentRead)
async def get_payment(
    user_id: UUID,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> PaymentRead:
    """Fetch a user's payment record (presigning proof URL in R2 mode)."""
    service = PaymentService(session)
    payment = await service.get_by_user_id(user_id)
    data = PaymentRead.model_validate(payment)
    if payment.proof_path and settings.storage_provider == "r2":
        try:
            data.proof_url = await storage.presigned_url(payment.proof_path, expires=3600)
        except Exception:
            pass
    return data