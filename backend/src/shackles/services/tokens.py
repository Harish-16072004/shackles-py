"""JWT token creation, verification, and HttpOnly cookie helpers."""

from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import Response
from jose import JWTError, jwt
from pydantic import BaseModel

from shackles.config import settings


_ALGORITHM = "HS256"

ACCESS_COOKIE_NAME = "shackles_access"
REFRESH_COOKIE_NAME = "shackles_refresh"
ACCESS_COOKIE_PATH = "/api"
REFRESH_COOKIE_PATH = "/api/auth"


class TokenPayload(BaseModel):
    """Decoded JWT payload."""

    sub: str          # user_id
    role: str
    ver: int = 0      # User.session_version for instant session revocation
    typ: str = "access"
    iss: str | None = None
    aud: str | None = None
    jti: str | None = None
    exp: datetime
    iat: datetime


def _create_token(
    user_id: UUID,
    role: str,
    *,
    session_version: int = 0,
    token_type: str,
    expires_delta: timedelta,
) -> str:
    """Create a signed JWT with standard security claims."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "ver": session_version,
        "typ": token_type,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "jti": uuid4().hex,
        "iat": now,
        "exp": now + expires_delta,
    }
    return jwt.encode(payload, settings.secret_key, algorithm=_ALGORITHM)


def create_access_token(
    user_id: UUID,
    role: str,
    session_version: int = 0,
    expires_delta: timedelta | None = None,
) -> str:
    """Create a short-lived signed JWT access token."""
    if expires_delta is None:
        expires_delta = timedelta(minutes=settings.access_token_expire_minutes)
    return _create_token(
        user_id,
        role,
        session_version=session_version,
        token_type="access",
        expires_delta=expires_delta,
    )


def create_refresh_token(
    user_id: UUID,
    role: str,
    session_version: int = 0,
    expires_delta: timedelta | None = None,
) -> str:
    """Create a signed JWT refresh token used only on /api/auth/refresh."""
    if expires_delta is None:
        expires_delta = timedelta(days=settings.refresh_token_expire_days)
    return _create_token(
        user_id,
        role,
        session_version=session_version,
        token_type="refresh",
        expires_delta=expires_delta,
    )


def _decode_token(token: str, expected_type: str) -> TokenPayload | None:
    """Decode and verify a JWT, enforcing issuer, audience, expiry, and token type."""
    try:
        raw = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[_ALGORITHM],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
        )
        payload = TokenPayload(**raw)
        if payload.typ != expected_type:
            return None
        return payload
    except (JWTError, ValueError, TypeError):
        return None


def decode_access_token(token: str) -> TokenPayload | None:
    """Decode and verify an access JWT. Returns None if invalid, expired, or wrong type."""
    return _decode_token(token, "access")


def decode_refresh_token(token: str) -> TokenPayload | None:
    """Decode and verify a refresh JWT. Returns None if invalid, expired, or wrong type."""
    return _decode_token(token, "refresh")


def extract_user_id(token: str) -> UUID | None:
    """Convenience: decode an access token and return just the user_id."""
    payload = decode_access_token(token)
    if payload is None:
        return None
    try:
        return UUID(payload.sub)
    except ValueError:
        return None


def set_auth_cookies(
    response: Response,
    access_token: str,
    refresh_token: str,
) -> None:
    """Attach HttpOnly access and refresh cookies to a response."""
    secure = settings.effective_cookie_secure
    samesite = settings.cookie_samesite
    domain = settings.cookie_domain or None

    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        max_age=settings.access_token_expire_minutes * 60,
        httponly=True,
        secure=secure,
        samesite=samesite,
        path=ACCESS_COOKIE_PATH,
        domain=domain,
    )
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=settings.refresh_token_expire_days * 86400,
        httponly=True,
        secure=secure,
        samesite=samesite,
        path=REFRESH_COOKIE_PATH,
        domain=domain,
    )


def clear_auth_cookies(response: Response) -> None:
    """Expire both HttpOnly auth cookies on the client."""
    secure = settings.effective_cookie_secure
    samesite = settings.cookie_samesite
    domain = settings.cookie_domain or None

    response.delete_cookie(
        key=ACCESS_COOKIE_NAME,
        path=ACCESS_COOKIE_PATH,
        domain=domain,
        secure=secure,
        samesite=samesite,
        httponly=True,
    )
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=REFRESH_COOKIE_PATH,
        domain=domain,
        secure=secure,
        samesite=samesite,
        httponly=True,
    )
