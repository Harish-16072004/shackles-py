"""Shared security utilities: URL validation, safe path segments, uploads, CSV, LIKE."""

from __future__ import annotations

import hashlib
from pathlib import Path
import re
from urllib.parse import urlsplit

from fastapi import UploadFile

from shackles.errors import INVALID_INPUT, DomainError

_SAFE_SEGMENT_RE = re.compile(r"^[A-Za-z0-9._-]+$")
_CSV_FORMULA_RE = re.compile(r"^[\t\r ]*[=+\-@]|^[\t\r]")


def safe_segment(value: str, label: str = "segment") -> str:
    """Validate and return a single safe storage/path segment."""
    cleaned = (value or "").strip()
    if (
        not cleaned
        or cleaned in (".", "..")
        or ".." in cleaned
        or "/" in cleaned
        or "\\" in cleaned
        or "\x00" in cleaned
        or not _SAFE_SEGMENT_RE.match(cleaned)
    ):
        raise DomainError(INVALID_INPUT, f"Invalid {label}.")
    return cleaned


def safe_filename(name: str, fallback_ext: str = "") -> str:
    """Return a sanitized basename containing only safe characters."""
    base = Path(name or f"file{fallback_ext}").name
    clean = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    if not clean or clean in (".", ".."):
        clean = f"file{fallback_ext}"
    return clean[:120]


def is_safe_href(raw: str | None, *, allow_relative: bool = True) -> bool:
    """Allow only http/https URLs and optionally single-slash relative paths."""
    if not raw:
        return False
    trimmed = raw.strip()
    if not trimmed:
        return False
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in trimmed):
        return False
    if trimmed.startswith("/"):
        if not allow_relative:
            return False
        if trimmed.startswith("//") or "\\" in trimmed:
            return False
        return True
    try:
        parsed = urlsplit(trimmed)
        return parsed.scheme.lower() in ("http", "https") and bool(parsed.netloc)
    except ValueError:
        return False


def validate_safe_href(raw: str | None, *, allow_relative: bool = True) -> str | None:
    """Return normalized safe href or raise DomainError(INVALID_INPUT)."""
    if raw is None:
        return None
    trimmed = raw.strip()
    if not trimmed:
        return None
    if not is_safe_href(trimmed, allow_relative=allow_relative):
        raise DomainError(INVALID_INPUT, "Invalid or unsafe URL scheme. Use http(s)://.")
    return trimmed


def escape_csv_cell(value: object) -> str:
    """Prevent CSV formula injection (Excel/Sheets)."""
    text = "" if value is None else str(value)
    if _CSV_FORMULA_RE.match(text):
        return "'" + text
    return text


def escape_like(term: str) -> str:
    """Escape SQL LIKE/ILIKE wildcard characters (\\, %, _)."""
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def hash_reset_token(raw_token: str) -> str:
    """Hash a password reset token with SHA-256 before storing or querying."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


async def read_upload_limited(upload: UploadFile, max_bytes: int, chunk_size: int = 64 * 1024) -> bytes:
    """Read an UploadFile in chunks, aborting immediately if it exceeds max_bytes."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise DomainError(
                INVALID_INPUT,
                f"File too large (max {max(1, max_bytes // (1024 * 1024))} MB).",
            )
        chunks.append(chunk)
    body = b"".join(chunks)
    if not body:
        raise DomainError(INVALID_INPUT, "Uploaded file is empty.")
    return body


_OLE2_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
_ZIP_MAGIC = (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08")


def matches_file_magic(data: bytes, ext: str) -> bool:
    """Check file signature bytes for supported image and document formats."""
    e = ext.lower().lstrip(".")
    if e in ("jpg", "jpeg"):
        return data.startswith(b"\xff\xd8\xff")
    if e == "png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if e == "gif":
        return data.startswith((b"GIF87a", b"GIF89a"))
    if e == "webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if e == "pdf":
        return data.startswith(b"%PDF-")
    if e in ("docx", "pptx"):
        return data.startswith(_ZIP_MAGIC)
    if e in ("doc", "ppt"):
        return data.startswith(_OLE2_MAGIC)
    return False
