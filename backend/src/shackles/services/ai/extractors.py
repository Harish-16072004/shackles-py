"""Extractors for PDF, Markdown, and JSON knowledge documents (mirrors shackles-next)."""

from __future__ import annotations

from io import BytesIO
import json
from pathlib import Path
import re
from typing import Any

from pypdf import PdfReader

from shackles.services.ai.types import ExtractedDocument, ExtractedSection

_DEFAULT_SECTION = "Introduction"
_LIST_LINE_RE = re.compile(r"^\s*(?:[-*+]\s+|\d+[.)]\s+|>\s*)")
_HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")


def extract_markdown(markdown: str) -> ExtractedDocument:
    lines = markdown.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    sections: list[ExtractedSection] = []
    heading_stack: list[tuple[int, str]] = []
    paragraph_lines: list[str] = []
    list_block: list[str] = []
    current_section = _DEFAULT_SECTION
    current_text = ""

    def section_name() -> str:
        return " > ".join(title for _, title in heading_stack) if heading_stack else _DEFAULT_SECTION

    def append_block(block: str) -> None:
        nonlocal current_text
        if not block:
            return
        current_text = f"{current_text}\n{block}" if current_text else block

    def flush_block() -> None:
        if paragraph_lines:
            append_block(" ".join(paragraph_lines))
            paragraph_lines.clear()
        if list_block:
            append_block("\n".join(list_block))
            list_block.clear()

    def flush_section() -> None:
        nonlocal current_text
        flush_block()
        text = current_text.strip()
        if text:
            sections.append(ExtractedSection(section=current_section, text=text))
        current_text = ""

    for line in lines:
        m = _HEADING_RE.match(line)
        if m:
            flush_section()
            level = len(m.group(1))
            title = m.group(2).strip()
            while heading_stack and heading_stack[-1][0] >= level:
                heading_stack.pop()
            heading_stack.append((level, title))
            current_section = section_name()
            continue

        stripped = line.strip()
        if not stripped:
            flush_block()
            continue

        if _LIST_LINE_RE.match(line):
            if paragraph_lines:
                flush_block()
            list_block.append(stripped)
            continue

        if list_block:
            flush_block()
        paragraph_lines.append(stripped)

    flush_section()
    if not sections:
        raise ValueError("Markdown extraction produced no readable text.")
    return ExtractedDocument(page_count=0, sections=sections)


def _format_value(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, str):
        cleaned = value.strip()
        return cleaned or None
    return None


def _record_label(record: Any, fallback: str) -> str:
    if isinstance(record, dict):
        for key in ("title", "name", "id", "slug"):
            val = _format_value(record.get(key))
            if val:
                return val
    return fallback


def _collect_json_sections(value: Any, base_section: str, out: list[ExtractedSection]) -> None:
    if isinstance(value, list):
        for idx, item in enumerate(value, start=1):
            label = _record_label(item, f"Item {idx}")
            sec = f"{base_section}: {label}"
            if isinstance(item, dict):
                primitives: list[str] = []
                nested: list[tuple[str, Any]] = []
                for k, v in item.items():
                    fv = _format_value(v)
                    if fv is not None:
                        primitives.append(f"{k}: {fv}")
                    elif isinstance(v, (dict, list)):
                        nested.append((k, v))
                if primitives:
                    out.append(ExtractedSection(section=sec, text="\n".join(primitives)))
                for k, v in nested:
                    _collect_json_sections(v, f"{sec} - {k}", out)
            else:
                fv = _format_value(item)
                if fv is not None:
                    out.append(ExtractedSection(section=sec, text=f"{base_section}: {fv}"))
        return

    if isinstance(value, dict):
        primitives = []
        nested = []
        for k, v in value.items():
            fv = _format_value(v)
            if fv is not None:
                primitives.append(f"{k}: {fv}")
            elif isinstance(v, (dict, list)):
                nested.append((k, v))
        if primitives:
            out.append(ExtractedSection(section=base_section, text="\n".join(primitives)))
        for k, v in nested:
            next_base = k if base_section == "Data" else f"{base_section} - {k}"
            _collect_json_sections(v, next_base, out)
        return

    fv = _format_value(value)
    if fv is not None:
        out.append(ExtractedSection(section=base_section, text=fv))


def extract_json(json_text: str) -> ExtractedDocument:
    parsed = json.loads(json_text)
    sections: list[ExtractedSection] = []
    _collect_json_sections(parsed, "Data", sections)
    normalized = [
        ExtractedSection(
            section="Details" if s.section == "Data" else s.section,
            text=s.text.strip(),
        )
        for s in sections
        if s.text.strip()
    ]
    if not normalized:
        raise ValueError("JSON extraction produced no readable text.")
    return ExtractedDocument(page_count=0, sections=normalized)


def extract_pdf(pdf_bytes: bytes) -> ExtractedDocument:
    reader = PdfReader(BytesIO(pdf_bytes))
    sections: list[ExtractedSection] = []
    for page_idx, page in enumerate(reader.pages, start=1):
        raw_text = (page.extract_text() or "").replace("\r\n", "\n").replace("\r", "\n")
        cleaned = "\n".join(line.strip() for line in raw_text.split("\n") if line.strip())
        if cleaned:
            sections.append(
                ExtractedSection(
                    section=f"Page {page_idx}",
                    text=cleaned,
                    page_number=page_idx,
                )
            )
    if not sections:
        raise ValueError("PDF extraction produced no readable text.")
    return ExtractedDocument(page_count=len(reader.pages), sections=sections)


def extract_document(path: Path, fmt: str) -> ExtractedDocument:
    if fmt == "pdf":
        return extract_pdf(path.read_bytes())
    text = path.read_text(encoding="utf-8")
    if fmt == "markdown":
        return extract_markdown(text)
    if fmt == "json":
        return extract_json(text)
    raise ValueError(f"Unsupported knowledge format: {fmt}")
