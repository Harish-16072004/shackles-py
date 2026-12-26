"""FastAPI dependencies — auth, session, and role/permission guards.

Every protected route uses one of:

    user: User = Depends(get_current_user)        # any logged-in user
    admin: User = Depends(get_current_admin)      # ADMIN only
    staff: User = Depends(get_current_staff)      # ADMIN | COORDINATOR | VOLUNTEER

Fine-grained permissions can also be enforced with:

    user: User = Depends(require_permission(Permission.SCAN_KIT))

And every route that touches the DB uses:

    session: AsyncSession = Depends(get_session)
"""

from collections.abc import Callable, Coroutine
from typing import Annotated, Any
from uuid import UUID

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.db.session import get_session
from shackles.models.enums import Permission, Role
from shackles.models.user import User
from shackles.repositories.user_repo import UserRepository
from shackles.services.permissions import has_permission
from shackles.services.tokens import ACCESS_COOKIE_NAME, decode_access_token


# Bearer token extractor. auto_error=False lets us craft our own 401
# messages instead of FastAPI's default.
_bearer = HTTPBearer(auto_error=False)


SessionDep = Annotated[AsyncSession, Depends(get_session)]


async def _resolve_user_from_credentials(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None,
    session: AsyncSession,
    *,
    strict: bool,
) -> User | None:
    token = request.cookies.get(ACCESS_COOKIE_NAME)
    if not token and credentials is not None and credentials.credentials:
        token = credentials.credentials

    if not token:
        if strict:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Not authenticated",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return None

    payload = decode_access_token(token)
    if payload is None:
        if strict:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired token",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return None

    try:
        user_id = UUID(payload.sub)
    except ValueError:
        if strict:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token payload",
            )
        return None

    user = await UserRepository(session).get(user_id)
    if user is None:
        if strict:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found",
            )
        return None

    if payload.ver != getattr(user, "session_version", 0):
        if strict:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has been invalidated. Please log in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return None

    return user


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: AsyncSession = Depends(get_session),
) -> User:
    """Decode the JWT (HttpOnly cookie or Bearer header) and return the user."""
    user = await _resolve_user_from_credentials(
        request, credentials, session, strict=True
    )
    assert user is not None
    return user


async def get_optional_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: AsyncSession = Depends(get_session),
) -> User | None:
    """Like get_current_user, but returns None instead of 401 (enforces session_version)."""
    return await _resolve_user_from_credentials(
        request, credentials, session, strict=False
    )


async def get_current_admin(
    user: User = Depends(get_current_user),
) -> User:
    """Require the ADMIN role."""
    if user.role != Role.ADMIN.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required",
        )
    return user


async def get_current_staff(
    user: User = Depends(get_current_user),
) -> User:
    """Require ADMIN, COORDINATOR, or VOLUNTEER."""
    allowed = {Role.ADMIN.value, Role.COORDINATOR.value, Role.VOLUNTEER.value}
    if user.role not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Staff access required",
        )
    return user


def require_permission(
    permission: Permission,
) -> Callable[..., Coroutine[Any, Any, User]]:
    """Dependency factory that verifies fine-grained RolePermission access.

    ADMIN users bypass the table lookup and are always granted access.
    """

    async def _guard(
        user: User = Depends(get_current_user),
    ) -> User:
        if user.role == Role.ADMIN.value:
            return user
        if not has_permission(user.role, permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Missing required permission: {permission.value}",
            )
        return user

    return _guard


# Aliases for cleaner signatures
CurrentUser = Annotated[User, Depends(get_current_user)]
OptionalUser = Annotated[User | None, Depends(get_optional_user)]
CurrentAdmin = Annotated[User, Depends(get_current_admin)]
CurrentStaff = Annotated[User, Depends(get_current_staff)]