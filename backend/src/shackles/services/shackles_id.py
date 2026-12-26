"""Shackles ID allocation.

Format: `SH{YY}{TYPE}{NNN}` where:
  - YY is the last two digits of the year (e.g., '26' for 2026)
  - TYPE is 'G' (General), 'W' (Workshop), or 'C' (Combo)
  - NNN is the zero-padded sequence number

Example: `SH26G001`, `SH26W042`, `SH26C501`

Allocation is serialized via `SELECT ... FOR UPDATE` on the sequence row,
so concurrent calls produce unique IDs without needing serializable
transactions or retry loops.
"""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.errors import DomainError, INVALID_INPUT
from shackles.models.enums import RegistrationType
from shackles.models.shackles_id_sequence import ShacklesIdSequence


# Segment letter per registration type
_TYPE_SEGMENT = {
    RegistrationType.GENERAL.value: "G",
    RegistrationType.WORKSHOP.value: "W",
    RegistrationType.COMBO.value: "C",
}


def _format_shackles_id(
    year: int,
    registration_type: str,
    sequence: int,
) -> str:
    """Format the sequence number into a Shackles ID string."""
    year_short = str(year)[-2:]
    type_segment = _TYPE_SEGMENT.get(registration_type, "G")
    return f"SH{year_short}{type_segment}{sequence:03d}"


async def allocate_shackles_id(
    session: AsyncSession,
    year: int,
    registration_type: str,
    start_from: int = 1,
    channel: str = "ONLINE",
) -> str:
    """Allocate the next Shackles ID for (year, registration_type, channel).

    Args:
        session: An active database session inside a transaction.
        year: The symposium year (e.g., 2026).
        registration_type: One of 'GENERAL', 'WORKSHOP', 'COMBO'.
        start_from: Floor for the sequence number. On-spot registrations
            use 500 to visually distinguish them from online ones.
        channel: 'ONLINE' or 'ON_SPOT' sequence bucket.

    Returns:
        The formatted Shackles ID string.

    Raises:
        DomainError(INVALID_INPUT) if year or type is invalid.
    """
    if not isinstance(year, int) or year < 2000 or year > 3000:
        raise DomainError(
            INVALID_INPUT,
            f"Invalid year: {year}",
            {"year": year},
        )

    if registration_type not in _TYPE_SEGMENT:
        raise DomainError(
            INVALID_INPUT,
            f"Invalid registration type: {registration_type}",
            {"registration_type": registration_type},
        )

    normalized_channel = channel.upper()
    if normalized_channel not in ("ONLINE", "ON_SPOT"):
        raise DomainError(
            INVALID_INPUT,
            f"Invalid channel: {channel}",
            {"channel": channel},
        )

    # Atomically ensure the row exists before locking it with FOR UPDATE
    init_stmt = (
        pg_insert(ShacklesIdSequence)
        .values(
            year=year,
            registration_type=registration_type,
            channel=normalized_channel,
            last_issued=start_from - 1,
        )
        .on_conflict_do_nothing(
            index_elements=["year", "registrationType", "channel"]
        )
    )
    await session.execute(init_stmt)

    stmt = (
        select(ShacklesIdSequence)
        .where(
            ShacklesIdSequence.year == year,
            ShacklesIdSequence.registration_type == registration_type,
            ShacklesIdSequence.channel == normalized_channel,
        )
        .with_for_update()
    )
    result = await session.execute(stmt)
    row = result.scalar_one()

    next_value = max(row.last_issued + 1, start_from)
    row.last_issued = next_value
    await session.flush()
    await session.refresh(row)

    return _format_shackles_id(year, registration_type, row.last_issued)


async def peek_next_shackles_id(
    session: AsyncSession,
    year: int,
    registration_type: str,
    start_from: int = 1,
    channel: str = "ONLINE",
) -> str:
    """Preview the next ID without consuming it.

    Useful for dry-run previews in the UI ("your ID will be SH26G042").
    """
    normalized_channel = channel.upper()
    if normalized_channel not in ("ONLINE", "ON_SPOT"):
        normalized_channel = "ONLINE"
    stmt = select(ShacklesIdSequence).where(
        ShacklesIdSequence.year == year,
        ShacklesIdSequence.registration_type == registration_type,
        ShacklesIdSequence.channel == normalized_channel,
    )
    result = await session.execute(stmt)
    row = result.scalar_one_or_none()

    if row is None:
        sequence = start_from
    else:
        sequence = max(row.last_issued + 1, start_from)

    return _format_shackles_id(year, registration_type, sequence)


async def get_sequence_state(
    session: AsyncSession,
    year: int,
) -> dict[str, int]:
    """Return the current last_issued value per (registration_type, channel)."""
    stmt = select(ShacklesIdSequence).where(ShacklesIdSequence.year == year)
    result = await session.execute(stmt)
    rows = result.scalars().all()
    return {
        f"{row.registration_type}:{row.channel}": row.last_issued
        for row in rows
    }