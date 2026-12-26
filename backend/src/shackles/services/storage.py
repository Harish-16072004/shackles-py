"""Cloudflare R2 storage service (S3-compatible via aioboto3).

Folder layout
─────────────
  payment-proofs/{transaction_id}/{filename}     ← private, presigned URL
  qr-codes/{shackles_id}/{shackles_id_lower}.png ← public r2.dev URL
  id-cards/{reg_type}/{filename}.pdf             ← private, presigned URL
  exports/{filename}                             ← private, presigned URL
  templates/{filename}                           ← read locally; not uploaded

The bucket name and all credentials are read from Settings.
Set STORAGE_PROVIDER=r2 in .env to activate; anything else falls back
to local-file behaviour so development stays zero-config.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

import aioboto3
from botocore.config import Config

from shackles.config import settings
from shackles.services.security import safe_filename, safe_segment

logger = logging.getLogger(__name__)

# ──────────────────────────────────────────────────────────────
# Internal session factory
# ──────────────────────────────────────────────────────────────

_SESSION = aioboto3.Session()

_BOTO_CONFIG = Config(
    signature_version="s3v4",
    retries={"max_attempts": 3, "mode": "standard"},
)


def _r2_endpoint() -> str | None:
    return (
        f"https://{settings.r2_account_id}.r2.cloudflarestorage.com"
        if settings.r2_account_id
        else None
    )


@asynccontextmanager
async def _client() -> AsyncIterator:
    """Yield an authenticated S3-compatible client for Cloudflare R2."""
    async with _SESSION.client(
        "s3",
        endpoint_url=_r2_endpoint(),
        aws_access_key_id=settings.r2_access_key_id,
        aws_secret_access_key=settings.r2_secret_access_key,
        region_name="auto",
        config=_BOTO_CONFIG,
    ) as s3:
        yield s3


# ──────────────────────────────────────────────────────────────
# Public API
# ──────────────────────────────────────────────────────────────


async def upload(
    key: str,
    data: bytes,
    content_type: str = "application/octet-stream",
) -> str:
    """Upload *data* at *key* inside the configured R2 bucket.

    Returns the public URL for the object:
    - If R2_PUBLIC_URL is set → ``{R2_PUBLIC_URL}/{key}``
    - Otherwise → the direct R2 dev URL (requires public bucket access)

    Args:
        key: Full storage path, e.g. ``payment-proofs/TXN-001/receipt.jpg``.
        data: Raw bytes to store.
        content_type: MIME type stored as object metadata.
    """
    async with _client() as s3:
        await s3.put_object(
            Bucket=settings.r2_bucket,
            Key=key,
            Body=data,
            ContentType=content_type,
        )
    logger.debug("[storage] uploaded key=%s bytes=%d", key, len(data))
    return public_url(key)


async def presigned_url(key: str, expires: int = 3600) -> str:
    """Generate a time-limited presigned GET URL for a private object.

    Args:
        key: Storage key of the object.
        expires: Seconds until the URL expires (default 1 hour).
    """
    async with _client() as s3:
        url: str = await s3.generate_presigned_url(
            "get_object",
            Params={"Bucket": settings.r2_bucket, "Key": key},
            ExpiresIn=expires,
        )
    return url


async def download(key: str) -> bytes:
    """Download a single object's raw bytes from the bucket."""
    async with _client() as s3:
        obj = await s3.get_object(Bucket=settings.r2_bucket, Key=key)
        body = obj["Body"]
        return await body.read()


async def delete(key: str) -> None:
    """Delete a single object from the bucket."""
    async with _client() as s3:
        await s3.delete_object(Bucket=settings.r2_bucket, Key=key)
    logger.debug("[storage] deleted key=%s", key)


def public_url(key: str) -> str:
    """Return the canonical public URL for *key*, or empty string if no public base URL is configured.

    Never returns the private ``*.r2.cloudflarestorage.com`` endpoint because
    browsers and email clients cannot fetch it without SigV4 signing.
    """
    base = (settings.effective_r2_public_url or "").rstrip("/")
    if not base:
        return ""
    return f"{base}/{key.lstrip('/')}"


# ──────────────────────────────────────────────────────────────
# Key helpers — keep path construction in one place
# ──────────────────────────────────────────────────────────────


def proof_key(transaction_id: str, filename: str) -> str:
    """Return the storage key for a payment proof image.

    Pattern: ``payment-proofs/{transaction_id}/{filename}``
    """
    safe_txn = safe_segment(transaction_id.replace(" ", "_"), "transaction_id")
    safe_name = safe_filename(filename)
    return f"payment-proofs/{safe_txn}/{safe_name}"


def qr_key(shackles_id: str) -> str:
    """Return the storage key for a participant's QR code PNG.

    Pattern: ``qr-codes/{shackles_id}/{shackles_id_lower}.png``

    Example: ``qr-codes/SH26C001/sh26c001.png``
    """
    safe_sid = safe_segment(shackles_id, "shackles_id")
    return f"qr-codes/{safe_sid}/{safe_sid.lower()}.png"


def id_card_key(reg_type: str, filename: str) -> str:
    """Return the storage key for a batch ID-card PDF.

    Pattern: ``id-cards/{reg_type}/{filename}``
    """
    safe_type = safe_segment(reg_type, "reg_type")
    safe_name = safe_filename(filename, ".pdf")
    return f"id-cards/{safe_type}/{safe_name}"


def paper_key(event_id: str, team_id: str, kind: str, filename: str) -> str:
    """Return the storage key for an abstract or presentation file.

    Pattern: ``paper-submissions/{event_id}/{team_id}/{kind}/{filename}``
    """
    safe_event = safe_segment(event_id, "event_id")
    safe_team = safe_segment(team_id, "team_id")
    safe_kind = safe_segment(kind, "kind")
    safe_name = safe_filename(filename)
    return f"paper-submissions/{safe_event}/{safe_team}/{safe_kind}/{safe_name}"


def export_key(filename: str) -> str:
    """Return the storage key for a CSV/data export file."""
    return f"exports/{safe_filename(filename)}"

