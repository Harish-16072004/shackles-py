"""Admin CSV exports.

All exports return a StreamingResponse with text/csv.
"""

import csv
from io import BytesIO, StringIO
from pathlib import Path
from uuid import UUID
import zipfile

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from shackles.api.deps import CurrentAdmin
from shackles.config import settings
from shackles.db.session import get_session
from shackles.models.accommodation import Accommodation
from shackles.models.admin_audit_log import AdminAuditLog
from shackles.models.event import Event
from shackles.models.event_registration import EventRegistration
from shackles.models.paper_submission import PaperSubmission
from shackles.models.payment import Payment
from shackles.models.user import User


from shackles.services.security import escape_csv_cell, safe_filename


router = APIRouter(prefix="/exports", tags=["admin-exports"])


def _csv_response(rows: list[list], headers: list[str], filename: str) -> StreamingResponse:
    """Build a streaming CSV response with formula-injection neutralization."""
    buf = StringIO()
    writer = csv.writer(buf)
    writer.writerow([escape_csv_cell(h) for h in headers])
    for row in rows:
        writer.writerow([escape_csv_cell(cell) for cell in row])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/payments")
async def export_payments(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    status: str | None = Query(default=None),
) -> StreamingResponse:
    """Export payments as CSV."""
    stmt = select(Payment).options(selectinload(Payment.user))
    if status:
        stmt = stmt.where(Payment.status == status.upper())
    stmt = stmt.order_by(Payment.created_at.desc())
    result = await session.execute(stmt)
    payments = result.scalars().all()

    rows = [
        [
            f"{p.user.first_name} {p.user.last_name}" if p.user else "",
            p.user.email if p.user else "",
            p.user.phone if p.user else "",
            p.amount,
            p.transaction_id,
            p.status,
            p.payment_channel,
            p.capture_source,
            p.year or "",
            p.verified_at.isoformat() if p.verified_at else "",
            p.created_at.isoformat(),
        ]
        for p in payments
    ]
    headers = [
        "Name", "Email", "Phone", "Amount", "Transaction ID",
        "Status", "Channel", "Capture Source", "Year",
        "Verified At", "Created At",
    ]
    return _csv_response(
        rows, headers, f"payments-{settings.active_year}.csv"
    )


@router.get("/registrations")
async def export_registrations(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    event_id: UUID | None = Query(default=None),
) -> StreamingResponse:
    """Export event registrations as CSV."""
    stmt = (
        select(EventRegistration)
        .options(
            selectinload(EventRegistration.user),
            selectinload(EventRegistration.event),
        )
        .order_by(EventRegistration.created_at.desc())
    )
    if event_id:
        stmt = stmt.where(EventRegistration.event_id == event_id)
    else:
        stmt = stmt.where(EventRegistration.year == settings.active_year)

    result = await session.execute(stmt)
    regs = result.scalars().all()

    rows = [
        [
            r.event.name if r.event else "",
            r.user.first_name if r.user else "",
            r.user.last_name if r.user else "",
            r.user.email if r.user else "",
            r.user.phone if r.user else "",
            r.user.shackles_id if r.user else "",
            r.team_name or "",
            r.member_role or "",
            "YES" if r.attended else "NO",
            r.attended_at.isoformat() if r.attended_at else "",
            r.source,
        ]
        for r in regs
    ]
    headers = [
        "Event", "First Name", "Last Name", "Email", "Phone",
        "Shackles ID", "Team", "Role", "Attended", "Attended At", "Source",
    ]
    return _csv_response(
        rows, headers, f"registrations-{settings.active_year}.csv"
    )


@router.get("/accommodations")
async def export_accommodations(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    gender: str = Query(pattern="^(MALE|FEMALE)$"),
) -> StreamingResponse:
    """Export accommodation requests filtered by gender."""
    stmt = (
        select(Accommodation)
        .join(User, Accommodation.user_id == User.id)
        .where(User.gender == gender)
        .options(selectinload(Accommodation.user))
        .order_by(Accommodation.created_at.desc())
    )
    result = await session.execute(stmt)
    accs = result.scalars().all()

    rows = [
        [
            a.user.first_name if a.user else "",
            a.user.last_name if a.user else "",
            a.user.email if a.user else "",
            a.user.phone if a.user else "",
            a.user.college_name if a.user else "",
            "; ".join(a.days),
            a.created_at.isoformat(),
        ]
        for a in accs
    ]
    headers = ["First Name", "Last Name", "Email", "Phone", "College", "Days", "Created"]
    return _csv_response(
        rows, headers, f"accommodations-{gender.lower()}-{settings.active_year}.csv"
    )


@router.get("/attendance")
async def export_attendance(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
    event_id: UUID | None = Query(default=None),
) -> StreamingResponse:
    """Export attendance records (attended=True) as CSV."""
    stmt = (
        select(EventRegistration)
        .where(EventRegistration.attended.is_(True))
        .options(
            selectinload(EventRegistration.user),
            selectinload(EventRegistration.event),
        )
        .order_by(EventRegistration.attended_at.desc())
    )
    if event_id:
        stmt = stmt.where(EventRegistration.event_id == event_id)
    regs = (await session.execute(stmt)).scalars().all()

    rows = [
        [
            r.event.name if r.event else "",
            r.user.shackles_id if r.user else "",
            f"{r.user.first_name} {r.user.last_name}" if r.user else "",
            r.user.email if r.user else "",
            r.user.phone if r.user else "",
            r.user.college_name if r.user else "",
            r.team_name or "",
            r.attended_at.isoformat() if r.attended_at else "",
        ]
        for r in regs
    ]
    headers = [
        "Event", "Shackles ID", "Name", "Email", "Phone",
        "College", "Team", "Attended At",
    ]
    return _csv_response(rows, headers, f"attendance-{settings.active_year}.csv")


@router.get("/audit")
async def export_audit_logs(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> StreamingResponse:
    """Export AdminAuditLog entries as CSV."""
    stmt = select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(5000)
    logs = (await session.execute(stmt)).scalars().all()

    rows = [
        [
            log.created_at.isoformat(),
            log.action,
            log.actor_email or log.actor_id,
            log.target or "",
            log.status,
            str(log.details) if log.details else "",
        ]
        for log in logs
    ]
    headers = ["Timestamp", "Action", "Actor", "Target", "Status", "Details"]
    return _csv_response(rows, headers, f"audit-logs-{settings.active_year}.csv")


def _to_date_cell(dt) -> str:
    if not dt:
        return ""
    return dt.strftime("%Y-%m-%d")


def _to_time_cell(dt) -> str:
    if not dt:
        return ""
    return dt.strftime("%H:%M")


def _first_field(row: dict[str, str], *aliases: str) -> str:
    for key in aliases:
        val = row.get(key.lower(), "").strip()
        if val:
            return val
    return ""


def _parse_bool(val: str, default: bool) -> bool:
    if not val:
        return default
    return val.strip().lower() in ("true", "1", "yes", "y")


def _parse_event_datetime(date_str: str, time_str: str):
    """Parse DD-MM-YYYY, DD/MM/YYYY, MM/DD/YYYY, or YYYY-MM-DD + optional HH:MM (IST)."""
    from datetime import datetime, timedelta, timezone
    import re

    raw_date = (date_str or "").strip()
    if not raw_date:
        return None

    m = re.match(r"^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$", raw_date)
    if m:
        p1, p2, year_s = int(m.group(1)), int(m.group(2)), m.group(3)
        if p2 > 12:
            day, month = p2, p1
        else:
            day, month = p1, p2
        iso_date = f"{year_s}-{month:02d}-{day:02d}"
    else:
        iso_date = raw_date.replace(" ", "T") if " " in raw_date and "T" not in raw_date else raw_date

    raw_time = (time_str or "").strip()
    ist = timezone(timedelta(hours=5, minutes=30))
    if "T" in iso_date:
        parsed = datetime.fromisoformat(iso_date.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=ist)

    time_part = raw_time if raw_time else "00:00"
    if len(time_part.split(":")) == 2:
        time_part = f"{time_part}:00"
    return datetime.fromisoformat(f"{iso_date}T{time_part}").replace(tzinfo=ist)


@router.get("/events")
async def export_events(
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> StreamingResponse:
    """Export events for the active year matching shackles-next CSV format."""
    from datetime import datetime, timezone

    stmt = (
        select(Event)
        .where(Event.year == settings.active_year)
        .order_by(Event.name.asc())
    )
    events = (await session.execute(stmt)).scalars().all()

    rows = [
        [
            e.name,
            e.year,
            e.type or "",
            e.category or ("WORKSHOP" if (e.type or "").upper() == "WORKSHOP" else "EVENT"),
            e.day_label or "",
            e.venue or "",
            _to_date_cell(e.date),
            _to_time_cell(e.date),
            _to_date_cell(e.end_date),
            _to_time_cell(e.end_date),
            e.description or "",
            e.rules_url or "",
            e.coordinator_name or "",
            e.coordinator_phone or "",
            e.trainer_name or "",
            e.contact_name or "",
            e.contact_phone or "",
            e.participation_mode,
            e.team_min_size if e.team_min_size is not None else "",
            e.team_max_size if e.team_max_size is not None else "",
            e.max_teams if e.max_teams is not None else "",
            e.max_participants if e.max_participants is not None else "",
            "true" if e.is_all_day else "false",
            "true" if e.is_active else "false",
        ]
        for e in events
    ]
    headers = [
        "name",
        "year",
        "type",
        "category",
        "dayLabel",
        "venue",
        "date",
        "time",
        "endDate",
        "endTime",
        "description",
        "rulesUrl",
        "coordinatorName",
        "coordinatorPhone",
        "trainerName",
        "contactName",
        "contactPhone",
        "participationMode",
        "teamMinSize",
        "teamMaxSize",
        "maxTeams",
        "maxParticipants",
        "isAllDay",
        "isActive",
    ]
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return _csv_response(rows, headers, f"events-export-{today}.csv")


@router.get("/templates/events")
async def events_csv_template(admin: CurrentAdmin) -> StreamingResponse:
    """Download event import CSV template matching shackles-next exactly."""
    from datetime import datetime, timezone

    headers = [
        "name",
        "type",
        "category",
        "dayLabel",
        "venue",
        "date",
        "time",
        "endDate",
        "endTime",
        "description",
        "rulesUrl",
        "coordinatorName",
        "coordinatorPhone",
        "trainerName",
        "contactName",
        "contactPhone",
        "participationMode",
        "teamMinSize",
        "teamMaxSize",
        "maxTeams",
        "maxParticipants",
        "isAllDay",
        "isActive",
    ]
    sample_row = [
        "Sample Event",
        "TECHNICAL",
        "EVENT",
        "DAY1",
        "Main Auditorium",
        f"{settings.active_year}-03-25",
        "09:00",
        f"{settings.active_year}-03-25",
        "16:00",
        "This is a sample event description.",
        "https://example.com/rules",
        "John Doe | Jane Smith",
        "9876543210 | 9876543211",
        "",
        "",
        "",
        "TEAM",
        "2",
        "4",
        "50",
        "200",
        "false",
        "true",
    ]
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return _csv_response([sample_row], headers, f"events-import-template-{today}.csv")


@router.get("/templates/registrations")
async def registrations_csv_template(admin: CurrentAdmin) -> StreamingResponse:
    """Download blank CSV template for registration imports."""
    headers = [
        "Event Name", "Email", "Team Name", "Member Role", "Source",
    ]
    return _csv_response([], headers, "registrations-import-template.csv")


_MAX_CSV_BYTES = 2 * 1024 * 1024
_MAX_CSV_ROWS = 2000
_MAX_CSV_FIELD_LEN = 5000


async def _parse_uploaded_csv(file: UploadFile) -> tuple[list[str], list[dict[str, str]]]:
    from shackles.services.security import read_upload_limited

    body = await read_upload_limited(file, _MAX_CSV_BYTES)
    try:
        text = body.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=400, detail="CSV must be UTF-8 encoded.") from exc
    reader = csv.reader(StringIO(text))
    rows = [r for r in reader if any((c or "").strip() for c in r)]
    if not rows:
        raise HTTPException(status_code=400, detail="CSV file is empty.")
    if len(rows) > _MAX_CSV_ROWS + 1:
        raise HTTPException(
            status_code=400,
            detail=f"CSV has too many rows (maximum {_MAX_CSV_ROWS} data rows).",
        )
    headers = [(h or "").strip().lower() for h in rows[0]]
    parsed: list[dict[str, str]] = []
    for r in rows[1:]:
        if any(len(c or "") > _MAX_CSV_FIELD_LEN for c in r):
            raise HTTPException(
                status_code=400,
                detail=f"CSV contains a field longer than {_MAX_CSV_FIELD_LEN} characters.",
            )
        parsed.append(
            {headers[i]: (r[i] if i < len(r) else "").strip() for i in range(len(headers))}
        )
    return headers, parsed


def _parse_int_opt(val: str) -> int | None:
    if not val:
        return None
    n = int(val)
    return n if n >= 1 else None


@router.post("/events/import")
async def import_events_csv(
    admin: CurrentAdmin,
    file: UploadFile = File(...),
    dry_run: bool = Query(default=False),
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Import/upsert events from shackles-next or legacy CSV format (supports dry_run)."""
    from shackles.services.audit import record_audit_log
    from shackles.services.security import validate_safe_href

    _, rows = await _parse_uploaded_csv(file)
    created = 0
    updated = 0
    errors: list[dict] = []

    for idx, row in enumerate(rows, start=2):
        name = _first_field(row, "name")
        if not name:
            errors.append({"row": idx, "error": "Missing event name."})
            continue
        try:
            year = int(_first_field(row, "year") or settings.active_year)
            ev_type = _first_field(row, "type") or None
            mode = (_first_field(row, "participationMode", "participation mode") or "INDIVIDUAL").upper()
            if mode not in ("INDIVIDUAL", "TEAM"):
                raise ValueError("participationMode must be INDIVIDUAL or TEAM.")
            category = (_first_field(row, "category") or "").upper() or None
            if not category:
                category = "WORKSHOP" if (ev_type or "").upper() == "WORKSHOP" else "EVENT"
            elif category not in ("EVENT", "WORKSHOP"):
                category = "EVENT"

            day_label = _first_field(row, "dayLabel", "day label") or None
            venue = _first_field(row, "venue") or None
            date_val = _parse_event_datetime(_first_field(row, "date"), _first_field(row, "time"))
            end_date_val = _parse_event_datetime(
                _first_field(row, "endDate", "end date"),
                _first_field(row, "endTime", "end time"),
            )
            if date_val and end_date_val and end_date_val < date_val:
                raise ValueError("endDate/endTime cannot be before date/time.")

            description = _first_field(row, "description") or None
            raw_rules_url = _first_field(row, "rulesUrl", "rules url") or None
            rules_url = validate_safe_href(raw_rules_url, allow_relative=True) if raw_rules_url else None
            coordinator_name = _first_field(row, "coordinatorName", "coordinator name") or None
            coordinator_phone = _first_field(row, "coordinatorPhone", "coordinator phone") or None
            trainer_name = _first_field(row, "trainerName", "trainer name") or None
            contact_name = _first_field(row, "contactName", "contact name") or None
            contact_phone = _first_field(row, "contactPhone", "contact phone") or None
            team_min = _parse_int_opt(_first_field(row, "teamMinSize", "team min"))
            team_max = _parse_int_opt(_first_field(row, "teamMaxSize", "team max"))
            if team_min is not None and team_max is not None and team_min > team_max:
                raise ValueError("teamMinSize cannot exceed teamMaxSize.")
            max_teams = _parse_int_opt(_first_field(row, "maxTeams", "max teams"))
            max_participants = _parse_int_opt(_first_field(row, "maxParticipants", "max participants"))
            is_all_day = _parse_bool(_first_field(row, "isAllDay", "is all day"), False)
            is_active = _parse_bool(_first_field(row, "isActive", "is active", "active"), True)

            existing = (
                await session.execute(
                    select(Event).where(
                        Event.year == year,
                        Event.name == name,
                    )
                )
            ).scalar_one_or_none()

            if existing is None:
                if not dry_run:
                    session.add(
                        Event(
                            name=name,
                            year=year,
                            category=category,
                            type=ev_type,
                            day_label=day_label,
                            venue=venue,
                            date=date_val,
                            end_date=end_date_val,
                            description=description,
                            rules_url=rules_url,
                            coordinator_name=coordinator_name,
                            coordinator_phone=coordinator_phone,
                            trainer_name=trainer_name,
                            contact_name=contact_name,
                            contact_phone=contact_phone,
                            participation_mode=mode,
                            team_min_size=team_min,
                            team_max_size=team_max,
                            max_teams=max_teams,
                            max_participants=max_participants,
                            is_all_day=is_all_day,
                            is_active=is_active,
                        )
                    )
                created += 1
            else:
                if not dry_run:
                    existing.category = category
                    if ev_type is not None:
                        existing.type = ev_type
                    if day_label is not None:
                        existing.day_label = day_label
                    if venue is not None:
                        existing.venue = venue
                    if date_val is not None:
                        existing.date = date_val
                    if end_date_val is not None:
                        existing.end_date = end_date_val
                    if description is not None:
                        existing.description = description
                    if rules_url is not None:
                        existing.rules_url = rules_url
                    if coordinator_name is not None:
                        existing.coordinator_name = coordinator_name
                    if coordinator_phone is not None:
                        existing.coordinator_phone = coordinator_phone
                    if trainer_name is not None:
                        existing.trainer_name = trainer_name
                    if contact_name is not None:
                        existing.contact_name = contact_name
                    if contact_phone is not None:
                        existing.contact_phone = contact_phone
                    existing.participation_mode = mode
                    if team_min is not None:
                        existing.team_min_size = team_min
                    if team_max is not None:
                        existing.team_max_size = team_max
                    if max_teams is not None:
                        existing.max_teams = max_teams
                    if max_participants is not None:
                        existing.max_participants = max_participants
                    existing.is_all_day = is_all_day
                    existing.is_active = is_active
                updated += 1
        except Exception as exc:
            errors.append({"row": idx, "error": str(exc)})

    if not dry_run:
        await record_audit_log(
            session,
            action="EVENTS_CSV_IMPORTED",
            actor=admin,
            target=str(settings.active_year),
            details={"created": created, "updated": updated, "errors": len(errors)},
        )
        await session.commit()

    return {
        "dry_run": dry_run,
        "total_rows": len(rows),
        "created": created,
        "updated": updated,
        "errors": errors,
    }


@router.post("/registrations/import")
async def import_registrations_csv(
    admin: CurrentAdmin,
    file: UploadFile = File(...),
    dry_run: bool = Query(default=False),
    session: AsyncSession = Depends(get_session),
) -> dict:
    """Import individual/team event registrations from CSV (supports dry_run)."""
    from shackles.services.audit import record_audit_log

    _, rows = await _parse_uploaded_csv(file)
    created = 0
    skipped = 0
    errors: list[dict] = []

    events_by_name = {
        e.name.strip().lower(): e
        for e in (
            await session.execute(select(Event).where(Event.year == settings.active_year))
        ).scalars().all()
    }

    for idx, row in enumerate(rows, start=2):
        event_name = (row.get("event name") or row.get("event") or "").strip().lower()
        email = (row.get("email") or "").strip().lower()
        if not event_name or not email:
            errors.append({"row": idx, "error": "Missing Event Name or Email."})
            continue
        event = events_by_name.get(event_name)
        if event is None:
            errors.append({"row": idx, "error": f"Event not found: {event_name}"})
            continue
        user = (
            await session.execute(select(User).where(User.email == email))
        ).scalar_one_or_none()
        if user is None:
            errors.append({"row": idx, "error": f"User not found: {email}"})
            continue
        existing = (
            await session.execute(
                select(EventRegistration).where(
                    EventRegistration.user_id == user.id,
                    EventRegistration.event_id == event.id,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            skipped += 1
            continue
        if not dry_run:
            session.add(
                EventRegistration(
                    user_id=user.id,
                    event_id=event.id,
                    team_name=row.get("team name") or None,
                    member_role=(row.get("member role") or "").upper() or None,
                    source=(row.get("source") or "IMPORT").upper(),
                    year=settings.active_year,
                )
            )
        created += 1

    if not dry_run:
        await record_audit_log(
            session,
            action="REGISTRATIONS_CSV_IMPORTED",
            actor=admin,
            target=str(settings.active_year),
            details={"created": created, "skipped": skipped, "errors": len(errors)},
        )
        await session.commit()

    return {
        "dry_run": dry_run,
        "total_rows": len(rows),
        "created": created,
        "skipped": skipped,
        "errors": errors,
    }


@router.get("/abstracts/{event_id}")
async def download_abstracts_zip(
    event_id: UUID,
    admin: CurrentAdmin,
    session: AsyncSession = Depends(get_session),
) -> StreamingResponse:
    """Bundle local abstract files for an event into a ZIP download."""
    stmt = (
        select(PaperSubmission)
        .where(
            PaperSubmission.event_id == event_id,
            PaperSubmission.abstract_url.is_not(None),
        )
        .options(selectinload(PaperSubmission.team))
    )
    submissions = (await session.execute(stmt)).scalars().all()
    if not submissions:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No abstracts found for this event.",
        )

    from shackles.services import storage
    from shackles.services.paper_submission_service import extract_paper_storage_key

    storage_root = (Path(settings.storage_local_root) / "paper-submissions" / str(event_id)).resolve()
    buf = BytesIO()
    added = 0
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for sub in submissions:
            if not sub.abstract_url:
                continue
            raw_team = sub.team.name if sub.team else str(sub.team_id)
            team_label = safe_filename(raw_team.replace(" ", "_"), "") or str(sub.team_id)
            key = extract_paper_storage_key(
                sub.abstract_url,
                expected_event_id=event_id,
                expected_team_id=sub.team_id,
            )
            if not key:
                continue
            entry_name = f"{team_label}_{safe_filename(Path(key).name)}"
            if settings.storage_provider == "r2":
                try:
                    data = await storage.download(key)
                    zf.writestr(entry_name, data)
                    added += 1
                    continue
                except Exception:
                    pass
            candidate = (Path(settings.storage_local_root).resolve() / key).resolve()
            if candidate.is_relative_to(storage_root) and candidate.is_file():
                zf.write(candidate, arcname=entry_name)
                added += 1

    if added == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Abstract files are not stored locally or could not be found.",
        )

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="abstracts-{event_id}.zip"'
        },
    )