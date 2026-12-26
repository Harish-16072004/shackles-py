"""Accommodation schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import Field, field_validator

from shackles.schemas.common import ApiBase, ApiRead, ApiWrite


class AccommodationCreate(ApiWrite):
    """Payload for POST /api/accommodation."""

    days: list[str] = Field(min_length=1, max_length=10)

    @field_validator("days")
    @classmethod
    def _validate_days(cls, values: list[str]) -> list[str]:
        cleaned = [v.strip() for v in values if v and v.strip()]
        if not cleaned:
            raise ValueError("Select at least one day.")
        if any(len(v) > 64 for v in cleaned):
            raise ValueError("Each day label must be 64 characters or fewer.")
        return list(dict.fromkeys(cleaned))


class AccommodationRead(ApiRead):
    """Public accommodation representation."""

    id: UUID
    user_id: UUID
    days: list[str]
    created_at: datetime