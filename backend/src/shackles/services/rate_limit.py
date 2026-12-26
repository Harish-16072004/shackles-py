"""Rate limiting via slowapi.

Uses in-memory storage (no external Redis broker required).
Applied per-route with the decorator:

    @router.post("/login")
    @limiter.limit("5/minute")
    async def login(request: Request, ...):
        ...
"""

from slowapi import Limiter
from slowapi.util import get_remote_address


# Global limiter. Routes opt in via decorators.
limiter = Limiter(
    key_func=get_remote_address,
    default_limits=[],  # No global default — routes choose their own
    headers_enabled=True,
)


# ============================================================
# Common limit strings — reference these in routes
# ============================================================

LIMIT_LOGIN = "10/minute"
LIMIT_REFRESH = "30/minute"
LIMIT_REGISTER = "5/hour"
LIMIT_PASSWORD_RESET = "5/hour"
LIMIT_CONTACT = "3/hour"
LIMIT_UPLOAD = "10/hour"
LIMIT_SCANNER = "120/minute"