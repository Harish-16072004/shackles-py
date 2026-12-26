"""Async SQLAlchemy engine and session factory."""

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from shackles.config import settings


def normalize_database_url(url: str) -> str:
    """Normalize PostgreSQL URLs (including Neon) for SQLAlchemy + asyncpg.

    - Converts ``postgres://`` or ``postgresql://`` to ``postgresql+asyncpg://``.
    - Converts libpq ``sslmode=`` query param to asyncpg's ``ssl=``.
    - Strips ``channel_binding`` (unsupported by asyncpg).
    """
    parts = urlsplit(url)
    scheme = parts.scheme
    if scheme in ("postgres", "postgresql"):
        scheme = "postgresql+asyncpg"

    query_items = parse_qsl(parts.query, keep_blank_values=True)
    normalized_query: list[tuple[str, str]] = []
    for key, value in query_items:
        if key == "sslmode":
            normalized_query.append(("ssl", value))
        elif key == "channel_binding":
            continue
        else:
            normalized_query.append((key, value))

    return urlunsplit(
        (scheme, parts.netloc, parts.path, urlencode(normalized_query), parts.fragment)
    )


def create_engine() -> AsyncEngine:
    """Create a configured async engine suitable for local Postgres and Neon."""
    return create_async_engine(
        normalize_database_url(settings.database_url),
        echo=settings.database_echo,
        pool_size=5,
        max_overflow=10,
        pool_pre_ping=True,
        pool_recycle=300,
    )


engine: AsyncEngine = create_engine()


SessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)
