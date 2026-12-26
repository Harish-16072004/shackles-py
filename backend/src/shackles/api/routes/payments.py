"""Participant payment routes — proof upload, payment submission, and status lookup."""

from pathlib import Path
import re
import uuid

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.api.deps import CurrentUser
from shackles.config import settings
from shackles.db.session import get_session
from shackles.errors import FORBIDDEN, INVALID_INPUT, DomainError
from shackles.schemas.payment import PaymentCreate, PaymentRead
from shackles.services import storage
from shackles.services.payment_service import PaymentService
from shackles.services.rate_limit import LIMIT_UPLOAD, limiter
from shackles.services.security import (
    matches_file_magic,
    read_upload_limited,
    safe_segment,
)


router = APIRouter(prefix="/payments", tags=["payments"])


_MAX_BYTES = 4 * 1024 * 1024
_ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
_SAFE_TXN_RE = re.compile(r"^[A-Za-z0-9_-]{3,100}$")

_MIME_TO_EXT: dict[str, str] = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
}


class ProofUploadResponse(BaseModel):
    proof_path: str
    proof_url: str


def _infer_extension(upload: UploadFile) -> str:
    ctype = (upload.content_type or "").lower()
    for mime, ext in _MIME_TO_EXT.items():
        if mime in ctype:
            return ext
    name = (upload.filename or "").lower()
    for ext in ("png", "webp", "gif", "jpg", "jpeg"):
        if name.endswith("." + ext):
            return "jpg" if ext == "jpeg" else ext
    return "jpg"


def _local_proof_url(key: str) -> str:
    rel_key = key.removeprefix("payment-proofs/")
    return f"{settings.public_app_url}/api/files/payment-proof/{rel_key}"


@router.post("/upload-proof", response_model=ProofUploadResponse)
@limiter.limit(LIMIT_UPLOAD)
async def upload_payment_proof(
    request: Request,
    response: Response,
    user: CurrentUser,
    file: UploadFile = File(...),
    transaction_id: str | None = Form(None),
) -> ProofUploadResponse:
    """Store an uploaded payment proof image in Cloudflare R2 or private local storage."""
    if file.content_type not in _ALLOWED_TYPES:
        raise DomainError(
            INVALID_INPUT,
            f"Unsupported file type: {file.content_type}",
        )

    body = await read_upload_limited(file, _MAX_BYTES)
    ext = _infer_extension(file)
    if not matches_file_magic(body, ext):
        raise DomainError(
            INVALID_INPUT,
            "File contents do not match an allowed image format (JPEG, PNG, WEBP, GIF).",
        )

    filename = f"{uuid.uuid4().hex[:12]}.{ext}"
    if transaction_id and transaction_id.strip():
        txn_folder = safe_segment(transaction_id.strip().replace(" ", "_"), "transaction_id")
    else:
        txn_folder = f"pending-{user.id}"
    key = storage.proof_key(txn_folder, filename)

    if settings.storage_provider == "r2":
        proof_url = await storage.upload(
            key,
            body,
            content_type=file.content_type or "image/jpeg",
        )
        if not proof_url:
            proof_url = _local_proof_url(key)
    else:
        base_dir = Path(settings.storage_local_root).resolve()
        absolute = (base_dir / key).resolve()
        if not absolute.is_relative_to(base_dir):
            raise DomainError(INVALID_INPUT, "Invalid storage path.")
        absolute.parent.mkdir(parents=True, exist_ok=True)
        absolute.write_bytes(body)
        proof_url = _local_proof_url(key)

    return ProofUploadResponse(proof_path=key, proof_url=proof_url)


@router.post("/upload-proof/finalize", response_model=ProofUploadResponse)
async def finalize_proof_key(
    transaction_id: str,
    proof_path: str,
    user: CurrentUser,
) -> ProofUploadResponse:
    """Re-key the caller's own pending proof upload under its transaction ID folder."""
    cleaned_txn = transaction_id.strip()
    if not _SAFE_TXN_RE.match(cleaned_txn):
        raise DomainError(
            INVALID_INPUT,
            "transaction_id must be 3-100 characters of letters, numbers, '-' or '_'.",
        )

    expected_re = re.compile(
        rf"^payment-proofs/pending-{re.escape(str(user.id))}/[a-f0-9]{{12}}\.(jpg|png|webp|gif)$"
    )
    if not expected_re.match(proof_path.strip()):
        raise DomainError(
            FORBIDDEN,
            "You can only finalize your own pending payment proof upload.",
        )

    filename = proof_path.rsplit("/", 1)[-1]
    new_key = storage.proof_key(cleaned_txn, filename)

    if settings.storage_provider != "r2":
        base_dir = (Path(settings.storage_local_root) / "payment-proofs").resolve()
        src = (Path(settings.storage_local_root) / proof_path).resolve()
        dst = (Path(settings.storage_local_root) / new_key).resolve()
        if not src.is_relative_to(base_dir) or not dst.is_relative_to(base_dir):
            raise DomainError(INVALID_INPUT, "Invalid file path.")
        if not src.is_file():
            raise DomainError(INVALID_INPUT, "Pending proof file not found.")
        dst.parent.mkdir(parents=True, exist_ok=True)
        src.replace(dst)
        return ProofUploadResponse(proof_path=new_key, proof_url=_local_proof_url(new_key))

    async with storage._client() as s3:
        await s3.copy_object(
            Bucket=settings.r2_bucket,
            CopySource={"Bucket": settings.r2_bucket, "Key": proof_path},
            Key=new_key,
        )
        await s3.delete_object(Bucket=settings.r2_bucket, Key=proof_path)

    new_url = storage.public_url(new_key) or _local_proof_url(new_key)
    return ProofUploadResponse(proof_path=new_key, proof_url=new_url)


@router.post("", response_model=PaymentRead, status_code=201)
async def submit_payment(
    payload: PaymentCreate,
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> PaymentRead:
    """Submit a payment record for the authenticated user."""
    from shackles.models.enums import PaymentCaptureSource, Role
    from shackles.services.registration_window import check_registration_window

    allow_on_spot = False
    if payload.capture_source == PaymentCaptureSource.ON_SPOT:
        if user.role in (Role.ADMIN.value, Role.COORDINATOR.value, Role.VOLUNTEER.value):
            allow_on_spot = True
        else:
            is_open, _ = check_registration_window("onspot")
            allow_on_spot = is_open

    service = PaymentService(session)
    payment = await service.create_for_user(
        user.id,
        payload,
        force_online_source=not allow_on_spot,
    )
    await session.commit()
    await session.refresh(payment)
    return PaymentRead.model_validate(payment)


@router.get("/me", response_model=PaymentRead)
async def get_my_payment(
    user: CurrentUser,
    session: AsyncSession = Depends(get_session),
) -> PaymentRead:
    """Fetch the authenticated user's payment record and verification status."""
    service = PaymentService(session)
    payment = await service.get_by_user_id(user.id)
    return PaymentRead.model_validate(payment)
