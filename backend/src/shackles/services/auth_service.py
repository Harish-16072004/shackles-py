"""AuthService — registration, login, password reset.

Owns the user-facing authentication flows. Depends on:
  - UserRepository
  - PaymentRepository
  - password utilities
  - token utilities
"""

import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.errors import (
    EMAIL_ALREADY_EXISTS,
    INVALID_CREDENTIALS,
    INVALID_TOKEN,
    PHONE_ALREADY_EXISTS,
    TOKEN_EXPIRED,
    DomainError,
)
from shackles.models.enums import Role
from shackles.models.user import User
from shackles.repositories.user_repo import UserRepository
from shackles.schemas.user import UserCreate
from shackles.services.password import hash_password, verify_password
from shackles.services.security import hash_reset_token
from shackles.services.tokens import (
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
)


_RESET_TOKEN_TTL = timedelta(minutes=15)
_RESET_TOKEN_BYTES = 32
_DUMMY_PASSWORD_HASH = hash_password(secrets.token_urlsafe(32))


class AuthService:
    """Registration, login, and password-reset flows."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session
        self.users = UserRepository(session)

    # ========================================================
    # Registration
    # ========================================================

    async def register(
        self,
        data: UserCreate,
        *,
        role: Role = Role.APPLICANT,
    ) -> User:
        """Create a new user from a validated UserCreate payload.

        Steps:
          1. Reject if email or phone already exists
          2. Hash the password
          3. Persist the user with the given role

        Does NOT create a payment record — that's the registration
        flow's responsibility (see registration_service).

        Raises:
            DomainError(EMAIL_ALREADY_EXISTS) if email is taken.
            DomainError(PHONE_ALREADY_EXISTS) if phone is taken.
        """
        # --- Uniqueness checks ---
        if await self.users.email_exists(data.email):
            raise DomainError(
                EMAIL_ALREADY_EXISTS,
                "An account with this email already exists.",
                {"email": data.email},
            )

        if await self.users.phone_exists(data.phone):
            raise DomainError(
                PHONE_ALREADY_EXISTS,
                "An account with this phone number already exists.",
                {"phone": data.phone},
            )

        # --- Hash password ---
        password_hash = hash_password(data.password)

        # --- Persist (guard against concurrent registration races) ---
        try:
            user = await self.users.create(
                first_name=data.first_name,
                last_name=data.last_name,
                email=data.email.lower(),
                phone=data.phone,
                password=password_hash,
                college_name=data.college_name,
                college_loc=data.college_loc,
                department=data.department,
                year_of_study=data.year_of_study,
                gender=data.gender,
                role=role.value,
                registration_type=data.registration_type.value,
            )
        except IntegrityError as exc:
            await self.session.rollback()
            raise DomainError(
                EMAIL_ALREADY_EXISTS,
                "An account with this email or phone already exists.",
            ) from exc
        return user

    # ========================================================
    # Login
    # ========================================================

    async def authenticate(
        self,
        email: str,
        password: str,
    ) -> User | None:
        """Verify credentials. Returns the User or None.

        Performs a constant-time password check even when the email
        isn't found, to avoid leaking account existence via timing.
        """
        user = await self.users.get_by_email(email)

        if user is None:
            # Valid dummy bcrypt hash so response time matches real account lookups
            verify_password(password, _DUMMY_PASSWORD_HASH)
            return None

        if not verify_password(password, user.password):
            return None

        return user

    def issue_token_pair(self, user: User) -> tuple[str, str]:
        """Issue a fresh (access_token, refresh_token) pair for a user."""
        ver = getattr(user, "session_version", 0) or 0
        access = create_access_token(
            user_id=user.id,
            role=user.role,
            session_version=ver,
        )
        refresh = create_refresh_token(
            user_id=user.id,
            role=user.role,
            session_version=ver,
        )
        return access, refresh

    async def login_with_refresh(
        self,
        email: str,
        password: str,
    ) -> tuple[User, str, str]:
        """Full login flow: verify credentials, issue access + refresh JWTs."""
        user = await self.authenticate(email, password)
        if user is None:
            raise DomainError(
                INVALID_CREDENTIALS,
                "Invalid email or password.",
            )
        access, refresh = self.issue_token_pair(user)
        return user, access, refresh

    async def login(
        self,
        email: str,
        password: str,
    ) -> tuple[User, str]:
        """Full login flow: verify credentials, issue access JWT."""
        user, access, _ = await self.login_with_refresh(email, password)
        return user, access

    async def refresh_session(
        self,
        refresh_token: str,
    ) -> tuple[User, str, str]:
        """Verify a refresh JWT and rotate into a fresh (access, refresh) pair."""
        payload = decode_refresh_token(refresh_token)
        if payload is None:
            raise DomainError(INVALID_TOKEN, "Invalid or expired refresh token.")
        try:
            user_id = UUID(payload.sub)
        except ValueError as exc:
            raise DomainError(INVALID_TOKEN, "Invalid refresh token payload.") from exc

        user = await self.users.get(user_id)
        if user is None:
            raise DomainError(INVALID_TOKEN, "User not found.")

        if payload.ver != (getattr(user, "session_version", 0) or 0):
            raise DomainError(
                INVALID_TOKEN,
                "Session has been invalidated. Please log in again.",
            )

        access, new_refresh = self.issue_token_pair(user)
        return user, access, new_refresh

    async def revoke_all_sessions(self, user_id: UUID) -> None:
        """Increment session_version to immediately invalidate all tokens."""
        user = await self.users.get(user_id)
        if user is None:
            return
        user.session_version = (getattr(user, "session_version", 0) or 0) + 1
        await self.session.flush()

    # ========================================================
    # Password reset — request
    # ========================================================

    async def request_password_reset(self, email: str) -> str | None:
        """Generate and store a password reset token for the email.

        Returns the raw token if the user exists, else None.

        The caller is responsible for emailing the token. We never
        reveal via the API whether the email exists — that's the API
        layer's concern.
        """
        user = await self.users.get_by_email(email)
        if user is None:
            return None

        raw_token = secrets.token_urlsafe(_RESET_TOKEN_BYTES)
        expiry = datetime.now(timezone.utc) + _RESET_TOKEN_TTL

        user.reset_token = hash_reset_token(raw_token)
        user.reset_token_expiry = expiry
        await self.session.flush()

        return raw_token

    # ========================================================
    # Password reset — consume
    # ========================================================

    async def reset_password(
        self,
        token: str,
        new_password: str,
    ) -> User:
        """Consume a reset token and set a new password.

        The token is invalidated on success (single-use).

        Raises:
            DomainError(INVALID_TOKEN) if the token doesn't exist.
            DomainError(TOKEN_EXPIRED) if it exists but is expired.
        """
        user = await self.users.get_by_reset_token(hash_reset_token(token))
        if user is None:
            raise DomainError(
                INVALID_TOKEN,
                "Invalid or expired reset token.",
            )

        if user.reset_token_expiry is None:
            raise DomainError(
                INVALID_TOKEN,
                "Invalid reset token.",
            )

        now = datetime.now(timezone.utc)
        if now > user.reset_token_expiry:
            raise DomainError(
                TOKEN_EXPIRED,
                "This reset link has expired. Please request a new one.",
            )

        # Update password, clear token, invalidate existing sessions
        user.password = hash_password(new_password)
        user.reset_token = None
        user.reset_token_expiry = None
        user.session_version = (getattr(user, "session_version", 0) or 0) + 1
        await self.session.flush()
        await self.session.refresh(user)

        return user

    # ========================================================
    # Password change (authenticated)
    # ========================================================

    async def change_password(
        self,
        user_id: UUID,
        current_password: str,
        new_password: str,
    ) -> User:
        """Change a logged-in user's password.

        Raises:
            DomainError(INVALID_CREDENTIALS) if current_password is wrong.
        """
        user = await self.users.get(user_id)
        if user is None:
            raise DomainError(
                INVALID_CREDENTIALS,
                "User not found.",
            )

        if not verify_password(current_password, user.password):
            raise DomainError(
                INVALID_CREDENTIALS,
                "Current password is incorrect.",
            )

        user.password = hash_password(new_password)
        user.session_version = (getattr(user, "session_version", 0) or 0) + 1
        await self.session.flush()
        await self.session.refresh(user)
        return user