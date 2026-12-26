"""HMAC-signed conversation history tokens for Mickey AI chat."""

import base64
import hashlib
import hmac
import json
import time
from typing import Any

from shackles.config import settings

_MAX_TURNS = 10
_TTL_SECONDS = 60 * 60 * 6  # 6 hours


def _sign(payload_b64: str) -> str:
    digest = hmac.new(
        settings.chat_history_secret.encode("utf-8"),
        payload_b64.encode("utf-8"),
        hashlib.sha256,
    ).digest()
    return base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")


def create_conversation_token(messages: list[dict[str, str]], user_id: str) -> str:
    """Pack and sign recent chat turns into a compact token."""
    trimmed = messages[-_MAX_TURNS:]
    payload: dict[str, Any] = {
        "u": user_id,
        "m": trimmed,
        "exp": int(time.time()) + _TTL_SECONDS,
    }
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    return f"{b64}.{_sign(b64)}"


def read_conversation_token(token: str | None, user_id: str) -> list[dict[str, str]]:
    """Verify signature, expiration, and user binding; return empty list if invalid."""
    if not token or "." not in token:
        return []
    try:
        b64, sig = token.split(".", 1)
        if not hmac.compare_digest(_sign(b64), sig):
            return []
        padding = "=" * (-len(b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(b64 + padding).decode("utf-8"))
        if payload.get("u") != user_id or int(payload.get("exp", 0)) < int(time.time()):
            return []
        msgs = payload.get("m", [])
        if not isinstance(msgs, list):
            return []
        return [
            {"role": str(m["role"]), "content": str(m["content"])}
            for m in msgs
            if isinstance(m, dict) and m.get("role") in ("user", "assistant") and isinstance(m.get("content"), str)
        ][-_MAX_TURNS:]
    except Exception:
        return []
