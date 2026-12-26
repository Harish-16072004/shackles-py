"""End-to-end Mickey RAG streaming pipeline (mirrors shackles-next ai.service.ts)."""

from __future__ import annotations

from collections.abc import AsyncIterator
import json
import logging

from sqlalchemy.ext.asyncio import AsyncSession

from shackles.config import settings
from shackles.services.ai.citation import CitationStreamFilter, resolve_sources
from shackles.services.ai.conversation_token import create_conversation_token
from shackles.services.ai.gemini import route_question_model
from shackles.services.ai.generation import (
    NO_EVIDENCE_FALLBACK,
    generate_grounded_stream,
)
from shackles.services.ai.query_rewriter import rewrite_query
from shackles.services.ai.retrieval import retrieve_relevant_chunks
from shackles.services.ai.structured_data import get_structured_data_context
from shackles.services.ai.types import EvidenceItem, SourceReference

logger = logging.getLogger(__name__)


def _sse(event: dict) -> str:
    return f"data: {json.dumps(event)}\n\n"


async def run_rag_chat_stream(
    session: AsyncSession,
    *,
    question: str,
    history: list[dict[str, str]],
    user_id: str,
) -> AsyncIterator[str]:
    """Stream SSE events: delta -> sources -> done (with signed historyToken)."""

    def finish(answer_text: str) -> str:
        new_history = [
            *history,
            {"role": "user", "content": question},
            {"role": "assistant", "content": answer_text},
        ]
        next_token = create_conversation_token(new_history, user_id)
        return _sse({"type": "done", "historyToken": next_token})

    if not settings.gemini_api_key:
        msg = (
            "Mickey AI is not configured yet. Please set GEMINI_API_KEY in backend/.env "
            "and run the knowledge ingestion script."
        )
        yield _sse({"type": "delta", "text": msg})
        yield _sse({"type": "sources", "sources": []})
        yield finish(msg)
        return

    # 1. Rewrite follow-up questions into standalone search queries
    standalone_query = await rewrite_query(question, history)

    # 2. Fetch live structured event data + vector retrieval
    struct_evidence, notes, matched_slugs = await get_structured_data_context(
        session, standalone_query
    )

    chunks = []
    # Skip vector description chunks for pure full-catalog/schedule listings so
    # all live DB events are returned cleanly without leaking unwanted descriptions.
    wants_description = any(
        w in standalone_query.lower()
        for w in ("description", "describe", "about", "overview", "rule", "eligib", "format", "round")
    )
    skip_vector_for_catalog = (
        bool(struct_evidence) and not matched_slugs and not wants_description
    )
    if not skip_vector_for_catalog:
        if matched_slugs:
            chunks = await retrieve_relevant_chunks(
                session, query=standalone_query, event_slugs=matched_slugs
            )
        if not chunks:
            chunks = await retrieve_relevant_chunks(session, query=standalone_query)

    # 3. Combine into numbered evidence [S1], [S2], ...
    evidence: list[EvidenceItem] = []
    for source, text in struct_evidence:
        evidence.append(
            EvidenceItem(ref=f"S{len(evidence) + 1}", source=source, text=text)
        )
    for chunk in chunks:
        evidence.append(
            EvidenceItem(
                ref=f"S{len(evidence) + 1}",
                source=SourceReference(
                    document_id=chunk.document_id or f"legacy:{chunk.event_slug}",
                    title=chunk.doc_title,
                    section=chunk.section or None,
                    page=chunk.page_number,
                ),
                text=chunk.content,
            )
        )

    if not evidence and not notes:
        yield _sse({"type": "delta", "text": NO_EVIDENCE_FALLBACK})
        yield _sse({"type": "sources", "sources": []})
        yield finish(NO_EVIDENCE_FALLBACK)
        return

    # 4. Route model complexity & stream grounded response
    model, _tier = await route_question_model(standalone_query)
    citation_filter = CitationStreamFilter()
    full_visible: list[str] = []

    try:
        async for raw_delta in generate_grounded_stream(
            question=question,
            standalone_query=standalone_query,
            evidence=evidence,
            notes=notes,
            history=history,
            model=model,
        ):
            clean = citation_filter.push(raw_delta)
            if clean:
                full_visible.append(clean)
                yield _sse({"type": "delta", "text": clean})

        tail = citation_filter.flush()
        if tail:
            full_visible.append(tail)
            yield _sse({"type": "delta", "text": tail})
    except Exception as exc:
        logger.warning("[rag.pipeline] generation failed: %s", type(exc).__name__)
        if not full_visible:
            err_msg = "AI service is temporarily unavailable. Please try again shortly."
            yield _sse({"type": "delta", "text": err_msg})
            yield _sse({"type": "sources", "sources": []})
            yield finish(err_msg)
            return

    cited_sources = resolve_sources(evidence, citation_filter.get_cited_refs())
    yield _sse(
        {
            "type": "sources",
            "sources": [s.to_dict() for s in cited_sources],
        }
    )
    yield finish("".join(full_visible))
