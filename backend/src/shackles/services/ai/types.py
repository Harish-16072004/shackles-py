"""Shared dataclasses for the Mickey RAG pipeline."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class SourceReference:
    document_id: str
    title: str
    section: str | None = None
    page: int | None = None

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "documentId": self.document_id,
            "title": self.title,
        }
        if self.section:
            out["section"] = self.section
        if self.page is not None:
            out["page"] = self.page
        return out


@dataclass
class RetrievedChunk:
    chunk_id: int
    document_id: str | None
    event_slug: str
    source_file: str
    doc_title: str
    section: str
    page_number: int | None
    chunk_index: int | None
    content: str
    metadata: dict[str, Any] = field(default_factory=dict)
    similarity: float = 0.0


@dataclass
class EvidenceItem:
    ref: str
    source: SourceReference
    text: str


@dataclass
class ExtractedSection:
    section: str
    text: str
    page_number: int | None = None


@dataclass
class ExtractedDocument:
    page_count: int
    sections: list[ExtractedSection]


@dataclass
class DocumentChunk:
    section: str
    content: str
    chunk_index: int
    page_number: int | None = None
