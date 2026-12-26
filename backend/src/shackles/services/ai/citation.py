"""Citation marker stream filter & source resolver (mirrors shackles-next citation.service.ts)."""

from __future__ import annotations

import re

from shackles.services.ai.types import EvidenceItem, SourceReference

_MARKER_RE = re.compile(r"^S\d+(?:\s*,\s*S?\d+)*$", re.IGNORECASE)
_PREFIX_RE = re.compile(r"^\s*(?:S\d*(?:\s*,\s*S?\d*)*)?\s*$", re.IGNORECASE)


def _parse_citation_marker(inner: str) -> list[str] | None:
    trimmed = inner.strip()
    if not _MARKER_RE.match(trimmed):
        return None
    refs: list[str] = []
    for part in trimmed.split(","):
        digits = part.strip().lstrip("Ss")
        if digits:
            refs.append(f"S{digits}")
    return refs or None


class CitationStreamFilter:
    """Removes streamed [S#] citation tags across chunk boundaries and tracks cited refs."""

    def __init__(self) -> None:
        self._buffer = ""
        self._cited: list[str] = []
        self._cited_set: set[str] = set()

    def push(self, delta: str) -> str:
        self._buffer += delta
        return self._drain(final=False)

    def flush(self) -> str:
        return self._drain(final=True)

    def get_cited_refs(self) -> list[str]:
        return list(self._cited)

    def _record(self, refs: list[str]) -> None:
        for ref in refs:
            if ref not in self._cited_set:
                self._cited_set.add(ref)
                self._cited.append(ref)

    def _drain(self, *, final: bool) -> str:
        output = ""
        while self._buffer:
            open_idx = self._buffer.find("[")
            if open_idx == -1:
                output += self._buffer
                self._buffer = ""
                break

            output += self._buffer[:open_idx]
            self._buffer = self._buffer[open_idx:]

            close_idx = self._buffer.find("]")
            if close_idx == -1:
                inner = self._buffer[1:]
                if not final and _PREFIX_RE.match(inner):
                    break
                if final:
                    output += self._buffer
                    self._buffer = ""
                    break
                output += "["
                self._buffer = self._buffer[1:]
                continue

            inner = self._buffer[1:close_idx]
            refs = _parse_citation_marker(inner)
            if refs is not None:
                self._record(refs)
                self._buffer = self._buffer[close_idx + 1 :]
                continue

            output += "["
            self._buffer = self._buffer[1:]

        return output


def resolve_sources(evidence: list[EvidenceItem], cited_refs: list[str]) -> list[SourceReference]:
    by_ref = {item.ref: item.source for item in evidence}
    seen: set[str] = set()
    sources: list[SourceReference] = []
    for ref in cited_refs:
        source = by_ref.get(ref)
        if source is None:
            continue
        key = f"{source.document_id}|{source.section or ''}|{source.page or ''}"
        if key in seen:
            continue
        seen.add(key)
        sources.append(source)
    return sources
