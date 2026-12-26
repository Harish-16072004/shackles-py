"""Token-aware overlapping chunker (mirrors shackles-next scripts/rag/chunker.ts)."""

from __future__ import annotations

import math
import re

from shackles.services.ai.types import DocumentChunk, ExtractedDocument

TARGET_MIN_TOKENS = 250
MAX_TOKENS = 450
OVERLAP_TOKENS = 60
CHARS_PER_TOKEN = 4

MAX_CHARS = MAX_TOKENS * CHARS_PER_TOKEN
OVERLAP_CHARS = OVERLAP_TOKENS * CHARS_PER_TOKEN

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


def estimate_tokens(text: str) -> int:
    return math.ceil(len(text) / CHARS_PER_TOKEN)


def _split_long_block(block: str, max_chars: int) -> list[str]:
    if len(block) <= max_chars:
        return [block]

    sentences = [s for s in _SENTENCE_SPLIT_RE.split(block) if s]
    units: list[str] = []
    current = ""

    def push_current() -> None:
        nonlocal current
        if current.strip():
            units.append(current.strip())
        current = ""

    for sentence in sentences:
        if len(sentence) > max_chars:
            push_current()
            words = [w for w in sentence.split() if w]
            piece = ""
            for word in words:
                candidate = f"{piece} {word}" if piece else word
                if len(candidate) <= max_chars:
                    piece = candidate
                else:
                    if piece:
                        units.append(piece)
                    if len(word) > max_chars:
                        for idx in range(0, len(word), max_chars):
                            chunk_slice = word[idx : idx + max_chars]
                            if len(chunk_slice) == max_chars:
                                units.append(chunk_slice)
                            else:
                                piece = chunk_slice
                    else:
                        piece = word
            if piece:
                push_current()
            continue

        candidate = f"{current} {sentence}" if current else sentence
        if len(candidate) <= max_chars:
            current = candidate
        else:
            push_current()
            current = sentence

    push_current()
    return units


def _overlap_tail(text: str) -> str:
    if len(text) <= OVERLAP_CHARS:
        return text.strip()
    tail = text[-OVERLAP_CHARS:]
    space_idx = tail.find(" ")
    return (tail if space_idx == -1 else tail[space_idx + 1 :]).strip()


def chunk_document(doc: ExtractedDocument) -> list[DocumentChunk]:
    chunks: list[DocumentChunk] = []
    chunk_index = 0

    for section in doc.sections:
        blocks = [line.strip() for line in section.text.split("\n") if line.strip()]
        units = [u for block in blocks for u in _split_long_block(block, MAX_CHARS)]
        if not units:
            continue

        current = ""
        has_content = False

        def finalize() -> None:
            nonlocal current, has_content, chunk_index
            if not has_content:
                return
            content = current.strip()
            if content:
                chunks.append(
                    DocumentChunk(
                        section=section.section,
                        page_number=section.page_number,
                        content=content,
                        chunk_index=chunk_index,
                    )
                )
                chunk_index += 1
            current = _overlap_tail(content)
            has_content = False

        for unit in units:
            if not has_content:
                combined = f"{current}\n{unit}" if current else unit
                current = combined if len(combined) <= MAX_CHARS else unit
                has_content = True
            else:
                combined = f"{current}\n{unit}"
                if len(combined) <= MAX_CHARS:
                    current = combined
                else:
                    finalize()
                    with_overlap = f"{current}\n{unit}" if current else unit
                    current = with_overlap if len(with_overlap) <= MAX_CHARS else unit
                    has_content = True

            if has_content and estimate_tokens(current) >= TARGET_MIN_TOKENS:
                finalize()

        if has_content:
            finalize()

    return chunks
