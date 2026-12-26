"""Server-side registration window enforcement (mirrors shackles-next lib/registration-window.ts)."""

from datetime import datetime, timezone

from shackles.config import settings

_DEFAULT_CLOSES_AT = datetime.fromisoformat("2027-01-01T00:00:00+05:30")


def _parse_iso(raw: str | None, fallback: datetime) -> datetime:
    if raw and raw.strip():
        try:
            dt = datetime.fromisoformat(raw.strip().replace("Z", "+00:00"))
            return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    return fallback


def get_online_closes_at() -> datetime:
    return _parse_iso(settings.registration_closes_at, _DEFAULT_CLOSES_AT)


def get_onspot_opens_at() -> datetime:
    return _parse_iso(settings.onspot_registration_opens_at, get_online_closes_at())


def check_registration_window(kind: str, now: datetime | None = None) -> tuple[bool, str | None]:
    """Check whether 'online' or 'onspot' registration is currently open."""
    current = now or datetime.now(timezone.utc)
    closes_at = get_online_closes_at()
    opens_at = get_onspot_opens_at()

    if kind == "online":
        if current >= closes_at:
            return False, "Online registration is closed. Please use on-spot registration."
        return True, None

    if current < opens_at:
        return False, "On-spot registration is not open yet. Please use online registration."
    return True, None
