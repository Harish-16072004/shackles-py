"""Live database grounding for schedule, availability, and registration-status queries.

Mirrors shackles-next src/server/services/ai/structured-data.service.ts.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import logging
import re

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.config import settings
from shackles.models.event import Event
from shackles.models.event_registration import EventRegistration
from shackles.models.team import Team
from shackles.services.ai.types import SourceReference

logger = logging.getLogger(__name__)

_IST = timezone(timedelta(hours=5, minutes=30))

_SCHEDULE_RE = re.compile(
    r"\b(when|where|venue|location|hall|room|what\s+time|what\s+date|what\s+day|which\s+day|schedule|timings?|start|starts|starting|begin|begins|ending|ends|date\s+of|event\s+date|event\s+details?|all\s+events?|list\s+(?:of\s+)?events?|what\s+events?|available\s+events?|events?\s+list|workshops?|day\s*[12])\b",
    re.IGNORECASE,
)
_AVAILABILITY_RE = re.compile(
    r"\b(slots?|seats?|availability|available|capacity|is\s+it\s+full|still\s+open|remaining|how\s+many\s+teams|how\s+many\s+participants|maximum\s+(?:number\s+of\s+)?(?:teams|participants)|max\s+(?:teams|participants))\b",
    re.IGNORECASE,
)
_REG_RE = re.compile(r"\b(registrations?|register|registering)\b", re.IGNORECASE)
_REG_STATUS_RE = re.compile(
    r"\b(open|opened|opening|closed|close|closing|status|currently|still|deadline|last\s+date)\b",
    re.IGNORECASE,
)


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", text.lower())).strip()


def _fmt_date(dt: datetime | None, all_day: bool = False) -> str | None:
    if dt is None:
        return None
    local = dt.astimezone(_IST) if dt.tzinfo is not None else dt.replace(tzinfo=_IST)
    if all_day:
        return local.strftime("%A, %d %B %Y")
    return local.strftime("%A, %d %B %Y, %I:%M %p IST")


def detect_structured_intents(question: str) -> list[str]:
    intents: list[str] = []
    if _SCHEDULE_RE.search(question):
        intents.append("schedule")
    if _AVAILABILITY_RE.search(question):
        intents.append("availability")
    if _REG_RE.search(question) and _REG_STATUS_RE.search(question):
        intents.append("registration_status")
    return intents


def find_mentioned_events(question: str, events: list[Event]) -> list[Event]:
    haystack = f" {_norm(question)} "
    matched: list[Event] = []
    for ev in events:
        name = _norm(ev.name)
        if name and f" {name} " in haystack:
            matched.append(ev)
    return matched


def _event_slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


async def get_structured_data_context(
    session: AsyncSession,
    question: str,
) -> tuple[list[tuple[SourceReference, str]], list[str], list[str]]:
    """Return (evidence_pairs, notes, matched_event_slugs)."""
    intents = detect_structured_intents(question)
    year = settings.active_year

    try:
        events = list(
            (
                await session.execute(
                    select(Event)
                    .where(Event.year == year)
                    .order_by(Event.category.asc(), Event.name.asc())
                )
            )
            .scalars()
            .all()
        )
    except Exception:
        logger.warning("[rag.structured] failed to load events")
        return [], ["Live event data is currently unavailable."], []

    mentioned = find_mentioned_events(question, events)
    matched_slugs = [_event_slug(ev.name) for ev in mentioned]

    if not intents:
        return [], [], matched_slugs

    evidence: list[tuple[SourceReference, str]] = []
    notes: list[str] = []
    seen: set[str] = set()

    def push(source: SourceReference, text: str) -> None:
        if source.document_id not in seen:
            seen.add(source.document_id)
            evidence.append((source, text))

    for intent in intents:
        if intent == "schedule":
            if mentioned:
                for ev in mentioned:
                    lines = [f"Event: {ev.name} ({ev.year})"]
                    if ev.day_label:
                        lines.append(f"Day label: {ev.day_label}")
                    if ev.venue:
                        lines.append(f"Venue: {ev.venue}")
                    start = _fmt_date(ev.date, ev.is_all_day)
                    end = _fmt_date(ev.end_date, ev.is_all_day)
                    if start:
                        lines.append(f"Start: {start}{' (all day)' if ev.is_all_day else ''}")
                    if end:
                        lines.append(f"End: {end}{' (all day)' if ev.is_all_day else ''}")
                    if not ev.is_active:
                        lines.append(f"Status: marked inactive for {ev.year}")
                    if len(lines) == 1:
                        notes.append(f"No published schedule or date is recorded for {ev.name} ({year}).")
                    else:
                        push(
                            SourceReference(
                                document_id=f"structured:event:{ev.id}:schedule",
                                title=f"Event data: {ev.name} ({ev.year})",
                                section="Schedule",
                            ),
                            "\n".join(lines),
                        )
            else:
                active = [e for e in events if e.is_active]
                if active:
                    lines = [f"All active events for {year} ({len(active)} total):"]
                    for ev in active:
                        parts: list[str] = []
                        cat_type = " / ".join(p for p in [ev.category, ev.type] if p)
                        if cat_type:
                            parts.append(cat_type)
                        if ev.day_label:
                            parts.append(ev.day_label)
                        if ev.venue:
                            parts.append(f"venue: {ev.venue}")
                        start = _fmt_date(ev.date, ev.is_all_day)
                        end = _fmt_date(ev.end_date, ev.is_all_day)
                        if start:
                            parts.append(f"starts {start}")
                        if end:
                            parts.append(f"ends {end}")
                        if ev.participation_mode == "TEAM":
                            size = (
                                f" ({ev.team_min_size}-{ev.team_max_size} members)"
                                if ev.team_min_size and ev.team_max_size
                                else ""
                            )
                            parts.append(f"TEAM{size}")
                        elif ev.participation_mode:
                            parts.append(ev.participation_mode)
                        lines.append(f"- {ev.name}: {', '.join(parts)}")
                    push(
                        SourceReference(
                            document_id=f"structured:event-schedule:{year}",
                            title=f"Event schedule ({year})",
                            section="Schedule",
                        ),
                        "\n".join(lines),
                    )
                else:
                    notes.append(f"No active events are recorded for {year}.")

        elif intent == "availability":
            if not mentioned:
                notes.append("Live availability requires a specific event name; no matching event was identified.")
                continue
            for ev in mentioned:
                lines = [f"Event: {ev.name} ({ev.year})"]
                if not ev.is_active:
                    lines.append(f"Status: marked inactive for {ev.year}, so it is not currently open.")
                participant_count = int(
                    await session.scalar(
                        select(func.count())
                        .select_from(EventRegistration)
                        .where(EventRegistration.event_id == ev.id)
                    )
                    or 0
                )
                team_count = int(
                    await session.scalar(
                        select(func.count())
                        .select_from(Team)
                        .where(Team.event_id == ev.id)
                    )
                    or 0
                )
                if ev.max_participants is not None:
                    rem = max(0, ev.max_participants - participant_count)
                    lines.extend(
                        [
                            f"Participants registered: {participant_count}",
                            f"Maximum participants: {ev.max_participants}",
                            f"Remaining participant slots: {rem}",
                        ]
                    )
                else:
                    lines.append(f"Participants registered: {participant_count}")
                if ev.max_teams is not None:
                    rem_t = max(0, ev.max_teams - team_count)
                    lines.extend(
                        [
                            f"Teams formed: {team_count}",
                            f"Maximum teams: {ev.max_teams}",
                            f"Remaining team slots: {rem_t}",
                        ]
                    )
                else:
                    lines.append(f"Teams formed: {team_count}")
                push(
                    SourceReference(
                        document_id=f"structured:event:{ev.id}:availability",
                        title=f"Event data: {ev.name} ({ev.year})",
                        section="Availability",
                    ),
                    "\n".join(lines),
                )

        elif intent == "registration_status":
            if mentioned:
                for ev in mentioned:
                    if not ev.is_active:
                        notes.append(f"{ev.name} is marked inactive for {year}, so it is not currently active for registration.")
                    else:
                        from shackles.services.registration_window import check_registration_window
                        is_open, reason = check_registration_window("online")
                        if is_open:
                            notes.append(f"Online symposium registration is currently open; {ev.name} is active.")
                        else:
                            notes.append(reason or f"Registration status for {ev.name} cannot be confirmed.")
            else:
                from shackles.services.registration_window import check_registration_window
                is_open, reason = check_registration_window("online")
                if is_open:
                    notes.append("Online symposium registration is currently open.")
                else:
                    notes.append(reason or "Online registration is currently closed.")

    return evidence, notes, matched_slugs
