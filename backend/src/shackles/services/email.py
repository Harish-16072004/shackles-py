"""Email sending — Resend API, SMTP (MailHog/production), and console fallback."""

import asyncio
import base64
from email.message import EmailMessage
import logging
import smtplib
from typing import Any

import httpx

from shackles.config import settings


logger = logging.getLogger(__name__)


_RESEND_ENDPOINT = "https://api.resend.com/emails"


async def _send_via_smtp(
    to: str,
    subject: str,
    html: str,
    inline_attachments: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Send an email over SMTP using aiosmtplib (or stdlib smtplib fallback).

    ``inline_attachments`` entries: ``{"filename", "content" (bytes), "content_type", "cid"}``.
    """
    sender = settings.effective_email_from
    password = settings.effective_smtp_password
    host = settings.smtp_host or "localhost"
    port = settings.smtp_port
    use_implicit_tls = settings.smtp_secure or port == 465
    use_starttls = (not use_implicit_tls) and bool(settings.smtp_user and password)

    msg = EmailMessage()
    msg["From"] = sender
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content("Please view this message in an HTML-capable email client.")
    msg.add_alternative(html, subtype="html")

    if inline_attachments:
        html_part = msg.get_payload()[1]
        for att in inline_attachments:
            maintype, _, subtype = att.get("content_type", "image/png").partition("/")
            html_part.add_related(
                att["content"],
                maintype=maintype or "image",
                subtype=subtype or "png",
                cid=f"<{att['cid']}>",
                filename=att.get("filename", "inline.png"),
            )

    try:
        import aiosmtplib  # type: ignore[import-not-found]

        await aiosmtplib.send(
            msg,
            hostname=host,
            port=port,
            username=settings.smtp_user or None,
            password=password or None,
            use_tls=use_implicit_tls,
            start_tls=use_starttls,
        )
        return {"success": True, "message_id": "smtp", "error": None}
    except ImportError:
        try:
            def _send_blocking() -> None:
                smtp_cls = smtplib.SMTP_SSL if use_implicit_tls else smtplib.SMTP
                with smtp_cls(host, port, timeout=15) as server:
                    if use_starttls:
                        server.starttls()
                    if settings.smtp_user and password:
                        server.login(settings.smtp_user, password)
                    server.send_message(msg)

            await asyncio.to_thread(_send_blocking)
            return {"success": True, "message_id": "smtp-stdlib", "error": None}
        except Exception as exc:
            logger.warning("[EMAIL:smtp-error] to=%s error=%s", to, exc)
            return {"success": False, "message_id": None, "error": str(exc)}
    except Exception as exc:
        logger.warning("[EMAIL:smtp-error] to=%s error=%s", to, exc)
        return {"success": False, "message_id": None, "error": str(exc)}


async def send_email(
    to: str,
    subject: str,
    html: str,
    inline_attachments: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Send a single email.

    Priority:
      1. Resend HTTP API if `settings.resend_api_key` is configured.
      2. SMTP (e.g., MailHog in local dev) if `settings.smtp_host` is configured.
      3. Console stdout fallback for zero-dependency development.

    Returns:
        {"success": bool, "message_id": str | None, "error": str | None}
    """
    if settings.resend_api_key:
        try:
            processed_html = html
            if inline_attachments:
                for att in inline_attachments:
                    b64 = base64.b64encode(att["content"]).decode("ascii")
                    data_uri = f"data:{att.get('content_type', 'image/png')};base64,{b64}"
                    processed_html = processed_html.replace(f"cid:{att['cid']}", data_uri)
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    _RESEND_ENDPOINT,
                    headers={
                        "Authorization": f"Bearer {settings.resend_api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": settings.effective_email_from,
                        "to": [to],
                        "subject": subject,
                        "html": processed_html,
                    },
                )
            if not resp.is_success:
                return {
                    "success": False,
                    "message_id": None,
                    "error": f"Resend error {resp.status_code}: {resp.text}",
                }
            data = resp.json()
            return {
                "success": True,
                "message_id": data.get("id"),
                "error": None,
            }
        except httpx.HTTPError as exc:
            logger.warning("[EMAIL:error] to=%s error=%s", to, exc)
            return {
                "success": False,
                "message_id": None,
                "error": str(exc),
            }

    if settings.smtp_host:
        return await _send_via_smtp(to, subject, html, inline_attachments=inline_attachments)

    logger.info(
        "[EMAIL:console] to=%s subject=%s (body omitted to avoid leaking tokens/codes)",
        to,
        subject,
    )
    return {
        "success": True,
        "message_id": "console-fallback",
        "error": None,
    }


async def send_email_batch(
    recipients: list[str],
    subject: str,
    html: str,
) -> list[dict[str, Any]]:
    """Send the same email to multiple recipients independently.

    Individual failures do not stop the batch.
    """
    results = []
    for recipient in recipients:
        result = await send_email(recipient, subject, html)
        results.append({"email": recipient, **result})
    return results