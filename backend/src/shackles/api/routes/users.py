"""User self-service routes — profile, QR details, and password."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentUser
from shackles.config import settings
from shackles.db.session import get_session
from shackles.schemas.common import MessageResponse
from shackles.schemas.user import (
    UserPasswordChange,
    UserRead,
    UserReadWithQR,
    UserUpdate,
)
from shackles.services import storage
from shackles.services.auth_service import AuthService
from shackles.services.qr import encode_qr_payload, generate_qr_image
from shackles.services.tokens import set_auth_cookies
from shackles.services.user_service import UserService


router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me", response_model=UserReadWithQR)
async def get_me(user: CurrentUser) -> UserReadWithQR:
    """Return the authenticated user's profile including a live, browser-loadable QR URL."""
    data = UserReadWithQR.model_validate(user)

    # Private R2 URLs (*.r2.cloudflarestorage.com) cannot be loaded by browsers.
    # Sign qr_path on demand or return the local/public URL.
    if user.qr_path and settings.storage_provider == "r2":
        public_base = settings.effective_r2_public_url
        if public_base:
            data.qr_image_url = f"{public_base.rstrip('/')}/{user.qr_path.lstrip('/')}"
        else:
            try:
                data.qr_image_url = await storage.presigned_url(user.qr_path, expires=3600)
            except Exception:
                # Clear broken private URL so frontend falls back cleanly
                data.qr_image_url = None
    elif data.qr_image_url and ".r2.cloudflarestorage.com" in data.qr_image_url:
        data.qr_image_url = None

    return data


@router.get("/me/qr.png")
async def get_my_qr_image(user: CurrentUser) -> Response:
    """Stream the authenticated participant's scannable QR PNG directly."""
    if not user.qr_token:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="QR pass has not been generated yet.",
        )
    payload = encode_qr_payload(user.qr_token, user.shackles_id, settings.active_year)
    png_bytes = generate_qr_image(payload)
    return Response(content=png_bytes, media_type="image/png")


@router.patch("/me", response_model=UserRead)
async def update_me(
    payload: UserUpdate,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> UserRead:
    """Update the authenticated user's profile."""
    service = UserService(session)
    updated = await service.update_profile(user.id, payload)
    await session.commit()
    await session.refresh(updated)
    return UserRead.model_validate(updated)


@router.post("/me/change-password", response_model=MessageResponse)
async def change_password(
    payload: UserPasswordChange,
    response: Response,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> MessageResponse:
    """Change the authenticated user's password and rotate current session cookies."""
    service = AuthService(session)
    updated_user = await service.change_password(
        user.id, payload.current_password, payload.new_password
    )
    await session.commit()
    access_token, refresh_token = service.issue_token_pair(updated_user)
    set_auth_cookies(response, access_token, refresh_token)
    return MessageResponse(message="Password changed successfully.")
