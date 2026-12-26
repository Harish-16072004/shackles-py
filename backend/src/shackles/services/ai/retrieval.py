"""pgvector cosine similarity retrieval (mirrors shackles-next retrieval.service.ts)."""

from __future__ import annotations

import logging
import re

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from shackles.config import settings
from shackles.services.ai.gemini import embed_query, to_vector_literal
from shackles.services.ai.types import RetrievedChunk

logger = logging.getLogger(__name__)

_TRAVEL_RE = re.compile(
    r"\b(transport(?:ation)?|travel|reach|train|bus|railway|station|kkdi|route|directions?|how\s+to\s+(?:get|come|reach)|auto(?:-rickshaw)?|distance|airport)\b",
    re.IGNORECASE,
)


def _row_to_chunk(r, default_sim: float = 0.0) -> RetrievedChunk:
    sim = float(r["similarity"]) if r.get("similarity") is not None else default_sim
    return RetrievedChunk(
        chunk_id=int(r["id"]),
        document_id=r["document_id"],
        event_slug=r["event_slug"],
        source_file=r["source_file"],
        doc_title=r["doc_title"],
        section=r["section"],
        page_number=r["page_number"],
        chunk_index=r["chunk_index"],
        content=r["content"],
        metadata=dict(r["metadata"] or {}),
        similarity=sim,
    )


async def _keyword_travel_chunks(session: AsyncSession) -> list[RetrievedChunk]:
    """Guarantee travel/transport chunks are included for transport-related queries."""
    try:
        sql = text(
            """
            SELECT c.id, c.document_id, c.event_slug, c.source_file, c.doc_title,
                   c.section, c.page_number, c.chunk_index, c.content, c.metadata,
                   1.0 AS similarity
              FROM rule_chunks c
              LEFT JOIN knowledge_documents d ON d.id = c.document_id
             WHERE (c.document_id IS NULL OR d.status = 'active')
               AND (
                    LOWER(c.section) LIKE '%how to reach%'
                 OR LOWER(c.section) LIKE '%by train%'
                 OR LOWER(c.section) LIKE '%by bus%'
                 OR LOWER(c.section) LIKE '%travel%'
                 OR LOWER(c.content) LIKE '%karaikkudi junction%'
                 OR LOWER(c.content) LIKE '%new bus stand%'
               )
             ORDER BY c.id ASC
             LIMIT 6
            """
        )
        rows = (await session.execute(sql)).mappings().all()
        return [_row_to_chunk(r, default_sim=1.0) for r in rows]
    except Exception:
        return []


async def retrieve_relevant_chunks(
    session: AsyncSession,
    *,
    query: str,
    top_k: int | None = None,
    event_slugs: list[str] | None = None,
) -> list[RetrievedChunk]:
    """Embed query and retrieve top-k matching chunks from rule_chunks."""
    if not settings.gemini_api_key:
        return []

    limit = max(1, min(20, top_k or settings.rag_top_k))
    try:
        query_vector = await embed_query(query)
    except Exception as exc:
        logger.warning("[rag.retrieval] embedding failed: %s", type(exc).__name__)
        return []

    vector_literal = to_vector_literal(query_vector)
    slugs = [s.strip().lower() for s in (event_slugs or []) if s and s.strip()]

    try:
        if slugs:
            sql = text(
                """
                SELECT c.id, c.document_id, c.event_slug, c.source_file, c.doc_title,
                       c.section, c.page_number, c.chunk_index, c.content, c.metadata,
                       1 - (c.embedding <=> CAST(:vec AS vector)) AS similarity
                  FROM rule_chunks c
                  LEFT JOIN knowledge_documents d ON d.id = c.document_id
                 WHERE (c.document_id IS NULL OR d.status = 'active')
                   AND LOWER(c.event_slug) = ANY(:slugs)
                 ORDER BY c.embedding <=> CAST(:vec AS vector)
                 LIMIT :lim
                """
            )
            params = {"vec": vector_literal, "slugs": slugs, "lim": limit}
        else:
            sql = text(
                """
                SELECT c.id, c.document_id, c.event_slug, c.source_file, c.doc_title,
                       c.section, c.page_number, c.chunk_index, c.content, c.metadata,
                       1 - (c.embedding <=> CAST(:vec AS vector)) AS similarity
                  FROM rule_chunks c
                  LEFT JOIN knowledge_documents d ON d.id = c.document_id
                 WHERE (c.document_id IS NULL OR d.status = 'active')
                 ORDER BY c.embedding <=> CAST(:vec AS vector)
                 LIMIT :lim
                """
            )
            params = {"vec": vector_literal, "lim": limit}

        rows = (await session.execute(sql, params)).mappings().all()
    except Exception as exc:
        logger.warning("[rag.retrieval] vector query unavailable (%s); run rag_ingest.py --init-schema", type(exc).__name__)
        return []

    chunks: list[RetrievedChunk] = []
    seen_ids: set[int] = set()
    min_sim = settings.rag_min_similarity
    for r in rows:
        chunk = _row_to_chunk(r)
        if min_sim is not None and chunk.similarity < min_sim:
            continue
        if chunk.chunk_id not in seen_ids:
            seen_ids.add(chunk.chunk_id)
            chunks.append(chunk)

    # Hybrid boost: always attach exact travel/transport sections for travel queries
    if _TRAVEL_RE.search(query):
        for chunk in await _keyword_travel_chunks(session):
            if chunk.chunk_id not in seen_ids:
                seen_ids.add(chunk.chunk_id)
                chunks.append(chunk)

    return chunks


async def get_rag_index_stats(session: AsyncSession) -> dict[str, int | bool]:
    """Return active document and chunk counts (safe even before schema init)."""
    try:
        docs = await session.scalar(
            text("SELECT COUNT(*) FROM knowledge_documents WHERE status = 'active'")
        ) or 0
        chunks = await session.scalar(text("SELECT COUNT(*) FROM rule_chunks")) or 0
        return {"initialized": True, "active_documents": int(docs), "total_chunks": int(chunks)}
    except Exception:
        return {"initialized": False, "active_documents": 0, "total_chunks": 0}
