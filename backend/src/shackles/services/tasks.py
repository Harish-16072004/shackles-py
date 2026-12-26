"""In-process async task helpers (replaces Redis/ARQ worker).

Runs email dispatch and QR generation directly inside the web process
without requiring an external Redis/Valkey broker.
"""

import logging
from pathlib import Path
from typing import Any
from uuid import UUID

from shackles.config import settings
from shackles.db.engine import SessionLocal
from shackles.repositories.payment_repo import PaymentRepository
from shackles.repositories.user_repo import UserRepository
from shackles.services import storage
from shackles.services.email import send_email
from shackles.services.email_templates import render_email_template
from shackles.services.qr import encode_qr_payload, generate_qr_image


logger = logging.getLogger(__name__)


# ============================================================
# Storage helpers — R2 or local fallback
# ============================================================

async def _store(
    key: str,
    body: bytes,
    content_type: str = "application/octet-stream",
) -> str:
    """Upload bytes to R2 (or local fallback) and return a safe URL."""
    if settings.storage_provider == "r2":
        return await storage.upload(key, body, content_type=content_type)
    base = Path(settings.storage_local_root).resolve()
    absolute = (base / key).resolve()
    if not absolute.is_relative_to(base):
        raise ValueError("Unsafe storage key.")
    absolute.parent.mkdir(parents=True, exist_ok=True)
    absolute.write_bytes(body)
    if key.startswith("qr-codes/"):
        return f"{settings.public_app_url}/api/users/me/qr.png"
    return ""


# ============================================================
# Email dispatch
# ============================================================

async def dispatch_email(
    template_name: str,
    to: str,
    context: dict[str, Any],
    inline_attachments: list[dict[str, Any]] | None = None,
) -> bool:
    """Render a template and send the email in-process.

    Failures are logged and swallowed so email issues do not break
    API requests.
    """
    try:
        subject = context.get("subject", "Shackles Symposium")
        html = render_email_template(template_name, context)
        result = await send_email(
            to,
            subject,
            html,
            inline_attachments=inline_attachments,
        )
        if not result["success"]:
            logger.warning(
                "[tasks] email send failed to=%s template=%s error=%s",
                to,
                template_name,
                result.get("error"),
            )
            return False
        logger.info("[tasks] email sent to=%s template=%s", to, template_name)
        return True
    except Exception as exc:
        logger.warning(
            "[tasks] failed to send email to=%s template=%s: %s",
            to,
            template_name,
            exc,
        )
        return False


# ============================================================
# QR generation
# ============================================================

async def generate_qr_for_user(
    user_id: str,
    qr_token: str,
    shackles_id: str,
    year: int,
) -> dict[str, str] | None:
    """Generate a QR image, upload it, update the user row, and send email.

    Returns dict with ``user_id``, ``key``, and ``url``, or ``None`` on error.
    """
    try:
        # 1. Encode payload & render PNG
        payload = encode_qr_payload(qr_token, shackles_id, year)
        png_bytes = generate_qr_image(payload)

        # 2. Upload to R2 (or local fallback)
        key = storage.qr_key(shackles_id)
        stored_url = await _store(key, png_bytes, content_type="image/png")

        # Resolve a browser-usable URL (presigned R2 URL when no public base URL is set)
        display_url: str | None = stored_url or None
        if settings.storage_provider == "r2" and not stored_url:
            try:
                display_url = await storage.presigned_url(key, expires=3600)
            except Exception as sign_exc:
                logger.warning("[tasks] failed to presign QR url for %s: %s", key, sign_exc)
                display_url = None

        # 3. Update DB & fetch package_type
        package_type = "EVENT_ONLY"
        user_email: str | None = None
        user_name = ""
        async with SessionLocal() as session:
            repo = UserRepository(session)
            payment_repo = PaymentRepository(session)
            user_uuid = UUID(user_id)
            user = await repo.get(user_uuid)
            payment = await payment_repo.get_by_user_id(user_uuid)
            if payment is not None and payment.package_type:
                package_type = payment.package_type
            if user is not None:
                user.qr_path = key
                # Only persist a genuinely public URL; private R2 buckets are signed on read
                user.qr_image_url = stored_url or None
                await session.commit()
                user_email = user.email
                user_name = f"{user.first_name} {user.last_name}".strip()

        logger.info("[tasks] QR generated for user=%s key=%s", user_id, key)

        # 4. Send payment-verified email with INLINE CID QR image (works everywhere!)
        if user_email:
            await dispatch_email(
                template_name="payment_verified",
                to=user_email,
                context={
                    "subject": f"Payment Verified — Shackles {year}",
                    "user_name": user_name,
                    "shackles_id": shackles_id,
                    "package_type": package_type,
                    "year": year,
                    "qr_image_url": "cid:qr-code",
                },
                inline_attachments=[
                    {
                        "filename": f"{shackles_id.lower()}-qr.png",
                        "content": png_bytes,
                        "content_type": "image/png",
                        "cid": "qr-code",
                    }
                ],
            )

        return {"user_id": user_id, "key": key, "url": display_url or ""}
    except Exception as exc:
        logger.warning("[tasks] QR generation failed for user=%s: %s", user_id, exc)
        return None


# ============================================================
# Maintenance
# ============================================================

async def cleanup_expired_invites() -> dict[str, int]:
    """Delete expired team invites from the database."""
    from shackles.repositories.team_invite_repo import TeamInviteRepository

    async with SessionLocal() as session:
        repo = TeamInviteRepository(session)
        deleted = await repo.delete_expired()
        await session.commit()
    logger.info("[tasks] cleanup deleted %d expired invites", deleted)
    return {"deleted": deleted}
