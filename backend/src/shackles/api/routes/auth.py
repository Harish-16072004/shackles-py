"""Auth routes — register, login, forgot, reset."""

from pydantic import BaseModel, EmailStr, Field

from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import OptionalUser
from shackles.config import settings
from shackles.db.session import get_session
from shackles.schemas.common import MessageResponse, validate_password_strength
from shackles.schemas.user import UserCreate, UserLogin, UserRead
from shackles.errors import INVALID_INPUT, DomainError
from shackles.services.auth_service import AuthService
from shackles.services.rate_limit import (
    LIMIT_LOGIN,
    LIMIT_PASSWORD_RESET,
    LIMIT_REFRESH,
    LIMIT_REGISTER,
    limiter,
)
from shackles.services.tasks import dispatch_email
from shackles.services.tokens import (
    REFRESH_COOKIE_NAME,
    clear_auth_cookies,
    set_auth_cookies,
)


router = APIRouter(prefix="/auth", tags=["auth"])


# ============================================================
# Response shapes
# ============================================================

class LoginResponse(BaseModel):
    user: UserRead
    token_type: str = "cookie"


class RegisterResponse(BaseModel):
    user: UserRead
    message: str


class ForgotPasswordResponse(BaseModel):
    success: bool = True
    message: str


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=10, max_length=200)
    new_password: str = Field(min_length=8, max_length=128)


# ============================================================
# Endpoints
# ============================================================

@router.post("/register", response_model=RegisterResponse, status_code=201)
@limiter.limit(LIMIT_REGISTER)
async def register(
    request: Request,
    response: Response,
    payload: UserCreate,
    session: AsyncSession = Depends(get_session),
) -> RegisterResponse:
    """Create a new user account."""
    from shackles.services.registration_window import check_registration_window

    is_open, reason = check_registration_window("online")
    if not is_open:
        is_onspot_open, _ = check_registration_window("onspot")
        if not is_onspot_open:
            raise DomainError(INVALID_INPUT, reason or "Registration is closed.")

    service = AuthService(session)
    user = await service.register(payload)
    await session.commit()
    return RegisterResponse(
        user=UserRead.model_validate(user),
        message="Account created. Please upload payment proof to activate.",
    )


@router.post("/login", response_model=LoginResponse)
@limiter.limit(LIMIT_LOGIN)
async def login(
    request: Request,
    response: Response,
    payload: UserLogin,
    session: AsyncSession = Depends(get_session),
) -> LoginResponse:
    """Authenticate with email + password and set HttpOnly auth cookies."""
    service = AuthService(session)
    user, access_token, refresh_token = await service.login_with_refresh(
        payload.email, payload.password
    )
    set_auth_cookies(response, access_token, refresh_token)
    return LoginResponse(user=UserRead.model_validate(user))


@router.post("/refresh", response_model=LoginResponse)
@limiter.limit(LIMIT_REFRESH)
async def refresh(
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
) -> LoginResponse:
    """Rotate access + refresh HttpOnly cookies using a valid refresh cookie."""
    refresh_token = request.cookies.get(REFRESH_COOKIE_NAME)
    if not refresh_token:
        clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing refresh token",
        )

    service = AuthService(session)
    try:
        user, new_access, new_refresh = await service.refresh_session(refresh_token)
    except DomainError as exc:
        clear_auth_cookies(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=exc.message,
        ) from exc

    set_auth_cookies(response, new_access, new_refresh)
    return LoginResponse(user=UserRead.model_validate(user))


@router.post("/logout", response_model=MessageResponse)
async def logout(
    response: Response,
    all_devices: bool = Query(default=False),
    user: OptionalUser = None,
    session: AsyncSession = Depends(get_session),
) -> MessageResponse:
    """Clear auth cookies. With all_devices=true, also revoke every active session."""
    if all_devices and user is not None:
        service = AuthService(session)
        await service.revoke_all_sessions(user.id)
        await session.commit()
    clear_auth_cookies(response)
    return MessageResponse(
        message="Logged out of all devices." if all_devices else "Logged out successfully."
    )


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
@limiter.limit(LIMIT_PASSWORD_RESET)
async def forgot_password(
    request: Request,
    response: Response,
    email: EmailStr = Body(...),
    session: AsyncSession = Depends(get_session),
) -> ForgotPasswordResponse:
    """Request a password reset email.

    Always returns success (even if the email doesn't exist) to avoid
    leaking account existence. The reset token is generated by the
    service and emailed in-process.
    """
    normalized_email = str(email).strip().lower()
    service = AuthService(session)
    raw_token = await service.request_password_reset(normalized_email)
    await session.commit()

    if raw_token is not None:
        reset_url = (
            f"{settings.frontend_url.rstrip('/')}/reset-password?token={raw_token}"
        )
        await dispatch_email(
            template_name="password_reset",
            to=normalized_email,
            context={
                "subject": "Reset Your Password — Shackles Symposium",
                "reset_url": reset_url,
                "expires_minutes": 15,
                "year": settings.active_year,
            },
        )

    return ForgotPasswordResponse(
        message="If an account exists, a reset link has been sent."
    )


@router.post("/reset-password", response_model=MessageResponse)
@limiter.limit(LIMIT_PASSWORD_RESET)
async def reset_password(
    request: Request,
    response: Response,
    payload: ResetPasswordRequest,
    session: AsyncSession = Depends(get_session),
) -> MessageResponse:
    """Consume a reset token and set a new password."""
    try:
        validate_password_strength(payload.new_password)
    except ValueError as exc:
        raise DomainError(INVALID_INPUT, str(exc)) from exc
    service = AuthService(session)
    await service.reset_password(payload.token, payload.new_password)
    await session.commit()
    return MessageResponse(message="Password reset successfully.")