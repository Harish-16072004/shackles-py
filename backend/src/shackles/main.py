"""FastAPI application entry point."""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from urllib.parse import urlsplit
from uuid import UUID, uuid4

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy import text

from shackles.api.errors import register_exception_handlers
from shackles.api.routes import (
    accommodations as accommodation_routes,
    auth as auth_routes,
    chat as chat_routes,
    contact as contact_routes,
    events as event_routes,
    files as file_routes,
    health as health_routes,
    payments as payment_routes,
    registrations as registration_routes,
    scanner as scanner_routes,
    staff as staff_routes,
    teams as team_routes,
    users as user_routes,
)
from shackles.api.routes.admin import admin_router
from shackles.config import settings
from shackles.db.engine import engine
from shackles.services.rate_limit import limiter
from shackles.services.tokens import ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME


_STATE_CHANGING_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


def _build_allowed_origins() -> list[str]:
    if settings.is_development:
        return [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:8000",
            "http://127.0.0.1:8000",
        ]
    return list(
        dict.fromkeys(
            o.rstrip("/")
            for o in (settings.frontend_url, settings.public_app_url)
            if o
        )
    )


def _extract_request_origin(request: Request) -> str | None:
    origin = request.headers.get("origin")
    if origin:
        return origin.rstrip("/")
    referer = request.headers.get("referer")
    if referer:
        parts = urlsplit(referer)
        if parts.scheme and parts.netloc:
            return f"{parts.scheme}://{parts.netloc}".rstrip("/")
    return None


async def _keep_alive_loop(url: str, interval_seconds: int) -> None:
    """Opt-in background ping loop to keep warm containers from going idle."""
    interval = max(60, interval_seconds)
    async with httpx.AsyncClient(timeout=10.0) as client:
        while True:
            await asyncio.sleep(interval)
            try:
                resp = await client.get(url)
                if resp.status_code >= 400:
                    print(f"[keep-alive] Unexpected status {resp.status_code} from {url}")
            except Exception as exc:
                print(f"[keep-alive] Ping failed: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    # ---- Startup ----
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        print("[startup] Database connected")
    except Exception as exc:
        print(f"[startup] Database connection FAILED: {exc}")

    # Ensure local storage directory exists (only needed in local mode)
    if settings.storage_provider == "local":
        Path(settings.storage_local_root).mkdir(parents=True, exist_ok=True)

    keep_alive_task: asyncio.Task[None] | None = None
    target_url = (settings.keep_alive_url or "").strip()
    if settings.keep_alive_enabled and target_url.startswith(("http://", "https://")):
        keep_alive_task = asyncio.create_task(
            _keep_alive_loop(target_url, settings.keep_alive_interval_seconds)
        )
        print(
            f"[startup] Keep-alive enabled every "
            f"{max(60, settings.keep_alive_interval_seconds)}s -> {target_url}"
        )

    print(
        f"[startup] {settings.app_name} "
        f"env={settings.environment} year={settings.active_year}"
    )

    try:
        yield
    finally:
        # ---- Shutdown ----
        if keep_alive_task is not None:
            keep_alive_task.cancel()
            with suppress(asyncio.CancelledError):
                await keep_alive_task
        await engine.dispose()
        print("[shutdown] Database pool disposed")


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        debug=settings.debug and settings.is_development,
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None if settings.is_production else "/redoc",
        openapi_url=None if settings.is_production else "/openapi.json",
        lifespan=lifespan,
    )

    # ---- Exception handlers ----
    register_exception_handlers(app)
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    # ---- Rate limiter state ----
    app.state.limiter = limiter

    # ---- CORS ----
    origins = _build_allowed_origins()
    allowed_origins_set = set(origins)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-Request-Id",
            "X-Requested-With",
        ],
    )

    # ---- CSRF Origin check, security headers & Request ID middleware ----
    @app.middleware("http")
    async def add_request_id_and_headers(request: Request, call_next):
        raw_req_id = request.headers.get("x-request-id")
        try:
            request_id = str(UUID(raw_req_id)) if raw_req_id else str(uuid4())
        except ValueError:
            request_id = str(uuid4())
        request.state.request_id = request_id

        # Defense-in-depth CSRF protection for cookie-authenticated mutations
        if request.method in _STATE_CHANGING_METHODS:
            has_auth_cookie = (
                ACCESS_COOKIE_NAME in request.cookies
                or REFRESH_COOKIE_NAME in request.cookies
            )
            has_bearer = request.headers.get("authorization", "").lower().startswith("bearer ")
            if has_auth_cookie and not has_bearer:
                req_origin = _extract_request_origin(request)
                if req_origin is not None:
                    if req_origin not in allowed_origins_set:
                        return JSONResponse(
                            status_code=403,
                            content={
                                "error": "CSRF check failed: untrusted origin.",
                                "code": "CSRF_REJECTED",
                            },
                            headers={"x-request-id": request_id},
                        )
                elif not settings.is_development:
                    return JSONResponse(
                        status_code=403,
                        content={
                            "error": "CSRF check failed: missing Origin header.",
                            "code": "CSRF_REJECTED",
                        },
                        headers={"x-request-id": request_id},
                    )

        response = await call_next(request)
        response.headers["x-request-id"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        if request.url.path.startswith("/api/auth/"):
            response.headers["Cache-Control"] = "no-store"
            response.headers["Pragma"] = "no-cache"
        if settings.is_production:
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        return response

    # ---- Public static files only (private proofs/papers are served via /api/files) ----
    if settings.storage_provider == "local":
        public_dir = Path(settings.storage_local_root) / "public"
        public_dir.mkdir(parents=True, exist_ok=True)
        app.mount(
            "/static/public",
            StaticFiles(directory=str(public_dir)),
            name="static-public",
        )

    # ---- Routers ----
    app.include_router(health_routes.router)
    app.include_router(health_routes.router, prefix="/api")
    app.include_router(auth_routes.router, prefix="/api")
    app.include_router(user_routes.router, prefix="/api")
    app.include_router(event_routes.router, prefix="/api")
    app.include_router(registration_routes.router, prefix="/api")
    app.include_router(team_routes.router, prefix="/api")
    app.include_router(contact_routes.router, prefix="/api")
    app.include_router(payment_routes.router, prefix="/api")
    app.include_router(scanner_routes.router, prefix="/api")
    app.include_router(accommodation_routes.router, prefix="/api")
    app.include_router(staff_routes.router, prefix="/api")
    app.include_router(file_routes.router, prefix="/api")
    app.include_router(chat_routes.router, prefix="/api")
    app.include_router(admin_router, prefix="/api")

    # ---- Root ----
    @app.get("/", tags=["meta"])
    async def root() -> dict[str, str]:
        return {
            "app": settings.app_name,
            "year": str(settings.active_year),
            "docs": "/docs" if not settings.is_production else "",
        }

    return app


app = create_app()


def run() -> None:
    """CLI entry point for `uv run shackles`."""
    import uvicorn

    uvicorn.run(
        "shackles.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.is_development,
    )
