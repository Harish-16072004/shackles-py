"""Interactively create a local development admin account."""

import asyncio
import getpass
import secrets
from urllib.parse import unquote, urlsplit

from shackles.config import settings
from shackles.db.engine import SessionLocal
from shackles.models.enums import Role
from shackles.repositories.user_repo import UserRepository
from shackles.schemas.user import UserCreate
from shackles.services.auth_service import AuthService


def _database_target() -> str:
    """Return a credential-free database target for the confirmation prompt."""
    parsed = urlsplit(settings.database_url)
    database = unquote(parsed.path.lstrip("/")) or "unknown database"
    host = parsed.hostname or "local socket"
    return f"{host}/{database}"


async def _create_admin(email: str, password: str) -> None:
    async with SessionLocal() as session:
        users = UserRepository(session)
        if await users.email_exists(email):
            raise SystemExit(
                f"An account with {email!r} already exists. "
                "No account or role was changed."
            )

        # User.phone is required and unique even though admins do not use it
        # to sign in. Generate a valid Indian mobile number for this local user.
        phone = f"9{secrets.randbelow(1_000_000_000):09d}"
        payload = UserCreate(
            first_name="Test",
            last_name="Admin",
            email=email,
            phone=phone,
            password=password,
            college_name="Local Development",
            college_loc="Local",
            department="Testing",
            year_of_study="N/A",
            gender="OTHER",
        )
        user = await AuthService(session).register(payload, role=Role.ADMIN)
        await session.commit()

    print(f"Created development admin {user.email!r} (id={user.id}).")
    print("Use the password you entered to sign in at POST /api/auth/login.")


def main() -> None:
    """Confirm a development database, then create one admin account."""
    if not settings.is_development:
        raise SystemExit(
            "Refusing to create a test admin unless ENVIRONMENT=development."
        )

    email = input("Admin email [admin@shackles.local]: ").strip().lower()
    email = email or "admin@shackles.local"

    print(f"Environment: {settings.environment}")
    print(f"Database:    {_database_target()}")
    if input("Create this local test admin? [y/N]: ").strip().lower() != "y":
        raise SystemExit("Cancelled; no changes made.")

    password = getpass.getpass("New admin password (hidden): ")
    confirmation = getpass.getpass("Confirm password: ")
    if password != confirmation:
        raise SystemExit("Passwords do not match; no changes made.")

    asyncio.run(_create_admin(email, password))


if __name__ == "__main__":
    main()
