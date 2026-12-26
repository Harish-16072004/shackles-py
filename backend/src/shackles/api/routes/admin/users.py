"""Admin user management routes — list, search, summary stats, role update, delete."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from shackles.api.deps import CurrentAdmin
from shackles.config import settings
from shackles.db.session import get_session
from shackles.errors import INVALID_INPUT, NOT_FOUND, DomainError
from shackles.models.enums import KitStatus, PaymentStatus, RegistrationType, Role
from shackles.models.payment import Payment
from shackles.models.user import User
from shackles.schemas.common import MessageResponse
from shackles.schemas.user import UserRead, UserRoleUpdate
from shackles.services import storage
from shackles.services.audit import record_audit_log
from shackles.services.security import escape_like

router = APIRouter(prefix="/users", tags=["admin-users"])


@router.get("")
async def list_users(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    search: str | None = Query(default=None, max_length=200),
    role: str | None = Query(default=None, max_length=30),
    registration_type: str | None = Query(default=None, max_length=30),
    payment_status: str | None = Query(default=None, max_length=30),
    kit_status: str | None = Query(default=None, max_length=30),
    sort: str = Query(default="date-desc"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=200),
) -> dict:
    """Paginated user directory matching shackles-next /admin/users."""
    stmt = select(User).options(selectinload(User.payment))
    count_stmt = select(func.count()).select_from(User)

    conditions = []
    if role:
        conditions.append(User.role == role.upper())
    else:
        conditions.append(User.role.in_([Role.APPLICANT.value, Role.PARTICIPANT.value]))
    if registration_type:
        conditions.append(User.registration_type == registration_type.upper())
    if kit_status:
        conditions.append(User.kit_status == kit_status.upper())
    if payment_status:
        conditions.append(User.payment.has(status=payment_status.upper()))
    if search and search.strip():
        q = f"%{escape_like(search.strip().lower())}%"
        conditions.append(
            or_(
                func.lower(User.first_name).like(q, escape="\\"),
                func.lower(User.last_name).like(q, escape="\\"),
                func.lower(User.email).like(q, escape="\\"),
                func.lower(User.phone).like(q, escape="\\"),
                func.lower(func.coalesce(User.shackles_id, "")).like(q, escape="\\"),
                func.lower(User.college_name).like(q, escape="\\"),
            )
        )

    for cond in conditions:
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    if sort == "name-asc":
        stmt = stmt.order_by(User.first_name.asc(), User.last_name.asc())
    elif sort == "name-desc":
        stmt = stmt.order_by(User.first_name.desc(), User.last_name.desc())
    elif sort == "type":
        stmt = stmt.order_by(User.registration_type.asc(), User.created_at.desc())
    else:
        stmt = stmt.order_by(User.created_at.desc())

    total = await session.scalar(count_stmt) or 0
    stmt = stmt.offset((page - 1) * limit).limit(limit)
    rows = (await session.execute(stmt)).scalars().all()

    participant_roles = [Role.APPLICANT.value, Role.PARTICIPANT.value]
    total_registered = await session.scalar(
        select(func.count()).select_from(User).where(User.role.in_(participant_roles))
    ) or 0
    verified_payments = await session.scalar(
        select(func.count()).select_from(Payment).where(Payment.status == PaymentStatus.VERIFIED.value)
    ) or 0
    pending_payments = await session.scalar(
        select(func.count()).select_from(Payment).where(Payment.status == PaymentStatus.PENDING.value)
    ) or 0
    rejected_payments = await session.scalar(
        select(func.count()).select_from(Payment).where(Payment.status == PaymentStatus.REJECTED.value)
    ) or 0
    general_only = await session.scalar(
        select(func.count()).select_from(User).where(
            User.role.in_(participant_roles),
            User.registration_type == RegistrationType.GENERAL.value,
        )
    ) or 0
    workshop_only = await session.scalar(
        select(func.count()).select_from(User).where(
            User.role.in_(participant_roles),
            User.registration_type == RegistrationType.WORKSHOP.value,
        )
    ) or 0
    combo = await session.scalar(
        select(func.count()).select_from(User).where(
            User.role.in_(participant_roles),
            User.registration_type == RegistrationType.COMBO.value,
        )
    ) or 0
    kits_issued = await session.scalar(
        select(func.count()).select_from(User).where(User.kit_status == KitStatus.ISSUED.value)
    ) or 0

    items = []
    for u in rows:
        item = UserRead.model_validate(u).model_dump(mode="json")
        proof_url = None
        if u.payment:
            proof_url = u.payment.proof_url
            if (
                settings.storage_provider == "r2"
                and u.payment.proof_path
                and not storage.public_url(u.payment.proof_path)
            ):
                try:
                    proof_url = await storage.presigned_url(u.payment.proof_path, expires=3600)
                except Exception:
                    proof_url = None
        item["payment"] = (
            {
                "status": u.payment.status,
                "amount": u.payment.amount,
                "proof_url": proof_url,
            }
            if u.payment
            else None
        )
        items.append(item)

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
        "pages": max(1, (total + limit - 1) // limit),
        "summary": {
            "total_registered": total_registered,
            "verified_payments": verified_payments,
            "pending_payments": pending_payments,
            "rejected_payments": rejected_payments,
            "general_only": general_only,
            "workshop_only": workshop_only,
            "combo": combo,
            "kits_issued": kits_issued,
        },
    }


@router.get("/{user_id}", response_model=UserRead)
async def get_user(
    user_id: UUID,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> UserRead:
    """Get a single user by ID."""
    user = await session.get(User, user_id)
    if user is None:
        raise DomainError(NOT_FOUND, "User not found.")
    return UserRead.model_validate(user)


@router.patch("/{user_id}/role", response_model=UserRead)
async def update_user_role(
    user_id: UUID,
    payload: UserRoleUpdate,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> UserRead:
    """Update a user's role and bump session_version to revoke stale JWTs."""
    user = await session.get(User, user_id)
    if user is None:
        raise DomainError(NOT_FOUND, "User not found.")

    old_role = user.role
    if old_role == Role.ADMIN.value and payload.role != Role.ADMIN:
        admin_count = await session.scalar(
            select(func.count()).select_from(User).where(User.role == Role.ADMIN.value)
        ) or 0
        if admin_count <= 1:
            raise DomainError(INVALID_INPUT, "Cannot demote the last remaining administrator.")
        if user.id == admin.id:
            raise DomainError(INVALID_INPUT, "You cannot demote your own admin account.")

    user.role = payload.role.value
    user.session_version = (getattr(user, "session_version", 0) or 0) + 1
    await record_audit_log(
        session,
        action="USER_ROLE_UPDATED",
        actor=admin,
        target=str(user.id),
        details={"email": user.email, "from": old_role, "to": user.role},
    )
    await session.commit()
    await session.refresh(user)
    return UserRead.model_validate(user)


@router.delete("/{user_id}", response_model=MessageResponse)
async def delete_user(
    user_id: UUID,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> MessageResponse:
    """Delete a user account (cascades registrations, teams, payments)."""
    if user_id == admin.id:
        raise DomainError(INVALID_INPUT, "You cannot delete your own admin account.")

    user = await session.get(User, user_id)
    if user is None:
        raise DomainError(NOT_FOUND, "User not found.")
    if user.role == Role.ADMIN.value:
        admin_count = await session.scalar(
            select(func.count()).select_from(User).where(User.role == Role.ADMIN.value)
        ) or 0
        if admin_count <= 1:
            raise DomainError(INVALID_INPUT, "Cannot delete the last remaining administrator.")

    await record_audit_log(
        session,
        action="USER_DELETED",
        actor=admin,
        target=str(user.id),
        details={"email": user.email, "role": user.role},
    )
    await session.delete(user)
    await session.commit()
    return MessageResponse(message="User deleted.")
