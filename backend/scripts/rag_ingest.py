r"""Knowledge ingestion CLI for Mickey RAG (mirrors shackles-next scripts/rag/ingest.ts).

Usage (from backend/):
    .\.venv\Scripts\python.exe scripts\rag_ingest.py --dry-run
    .\.venv\Scripts\python.exe scripts\rag_ingest.py --init-schema
    .\.venv\Scripts\python.exe scripts\rag_ingest.py --init-schema --force
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
from pathlib import Path
import sys

# Ensure src/ is importable when invoked as a standalone script
_BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_BACKEND_DIR / "src"))

from sqlalchemy import text  # noqa: E402

from shackles.config import settings  # noqa: E402
from shackles.db.engine import engine  # noqa: E402
from shackles.services.ai.chunker import chunk_document  # noqa: E402
from shackles.services.ai.extractors import extract_document  # noqa: E402
from shackles.services.ai.gemini import embed_documents, to_vector_literal  # noqa: E402


def _resolve_knowledge_dir() -> Path:
    if settings.rag_knowledge_dir.strip():
        return Path(settings.rag_knowledge_dir).resolve()
    return (_BACKEND_DIR.parent / "knowledge").resolve()


def _sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


async def _init_schema() -> None:
    sql_path = _BACKEND_DIR / "sql" / "rag_init.sql"
    sql = sql_path.read_text(encoding="utf-8")
    # Split statements safely for asyncpg (simple script without dollar-quoting)
    statements = [s.strip() for s in sql.split(";") if s.strip() and not all(
        line.strip().startswith("--") or not line.strip() for line in s.splitlines()
    )]
    async with engine.begin() as conn:
        for stmt in statements:
            await conn.execute(text(stmt))
    print(f"[rag:init] Applied {len(statements)} statements from {sql_path.name}.")


async def _ingest(*, dry_run: bool, force: bool, init_schema: bool) -> None:
    knowledge_dir = _resolve_knowledge_dir()
    manifest_path = knowledge_dir / "manifest.json"
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Manifest not found: {manifest_path}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    docs = [d for d in manifest.get("documents", []) if d.get("enabled", True)]
    print(f"[rag:ingest] Loaded {len(docs)} enabled document(s) from {manifest_path}")

    if init_schema and not dry_run:
        await _init_schema()

    if not dry_run and not settings.gemini_api_key:
        raise RuntimeError("Missing GEMINI_API_KEY in backend/.env")

    total_chunks = 0
    ingested = 0
    skipped = 0
    active_ids: set[str] = set()

    for doc in docs:
        doc_id = doc["id"]
        title = doc["title"]
        rel_path = doc["path"]
        fmt = doc["format"]
        event_slug = doc.get("eventSlug") or None
        file_path = (knowledge_dir / rel_path).resolve()

        if not file_path.is_relative_to(knowledge_dir) or not file_path.is_file():
            print(f"  [ERROR] Missing or invalid path: {rel_path}")
            continue

        active_ids.add(doc_id)
        content_hash = _sha256_file(file_path)
        extracted = extract_document(file_path, fmt)
        chunks = chunk_document(extracted)
        total_chunks += len(chunks)

        if dry_run:
            print(
                f"  [DRY-RUN] {doc_id} ({fmt}, slug={event_slug or 'general'}): "
                f"{len(extracted.sections)} section(s) -> {len(chunks)} chunk(s)"
            )
            continue

        async with engine.begin() as conn:
            existing_hash = await conn.scalar(
                text("SELECT content_hash FROM knowledge_documents WHERE id = :id AND status = 'active'"),
                {"id": doc_id},
            )
            if not force and existing_hash == content_hash:
                skipped += 1
                print(f"  [SKIP] {doc_id} (unchanged)")
                continue

        print(f"  [EMBED] {doc_id}: embedding {len(chunks)} chunk(s)...")
        embed_inputs = [f"{title}\nSection: {c.section}\n\n{c.content}" for c in chunks]
        vectors = await embed_documents(embed_inputs)
        slug_val = event_slug or "general"

        payload = [
            {
                "section": c.section,
                "page_number": c.page_number,
                "chunk_index": c.chunk_index,
                "content": c.content,
                "embedding": to_vector_literal(vec),
                "metadata": {"type": doc.get("type"), "format": fmt},
            }
            for c, vec in zip(chunks, vectors, strict=True)
        ]

        async with engine.begin() as conn:
            await conn.execute(
                text(
                    """
                    INSERT INTO knowledge_documents
                      (id, title, source_path, source_type, event_slug, content_hash, version, status)
                    VALUES (:id, :title, :path, :fmt, :slug, :hash, 1, 'active')
                    ON CONFLICT (id) DO UPDATE SET
                      title = EXCLUDED.title,
                      source_path = EXCLUDED.source_path,
                      source_type = EXCLUDED.source_type,
                      event_slug = EXCLUDED.event_slug,
                      content_hash = EXCLUDED.content_hash,
                      version = knowledge_documents.version + 1,
                      status = 'active',
                      updated_at = NOW()
                    """
                ),
                {
                    "id": doc_id,
                    "title": title,
                    "path": rel_path,
                    "fmt": fmt,
                    "slug": event_slug,
                    "hash": content_hash,
                },
            )
            await conn.execute(
                text("DELETE FROM rule_chunks WHERE document_id = :id"),
                {"id": doc_id},
            )
            await conn.execute(
                text(
                    """
                    INSERT INTO rule_chunks
                      (document_id, event_slug, source_file, doc_title, section,
                       page_number, chunk_index, content, embedding, metadata)
                    SELECT :id, :slug, :path, :title,
                           x.section, x.page_number, x.chunk_index, x.content,
                           CAST(x.embedding AS vector), COALESCE(x.metadata, '{}'::jsonb)
                      FROM jsonb_to_recordset(CAST(:payload AS jsonb)) AS x(
                        section text,
                        page_number integer,
                        chunk_index integer,
                        content text,
                        embedding text,
                        metadata jsonb
                      )
                    """
                ),
                {
                    "id": doc_id,
                    "slug": slug_val,
                    "path": rel_path,
                    "title": title,
                    "payload": json.dumps(payload),
                },
            )
        ingested += 1
        print(f"  [OK] {doc_id}: stored {len(chunks)} chunk(s)")

    if not dry_run:
        async with engine.begin() as conn:
            db_ids = list(
                (await conn.execute(text("SELECT id FROM knowledge_documents WHERE status = 'active'")))
                .scalars()
                .all()
            )
            for db_id in db_ids:
                if db_id not in active_ids:
                    await conn.execute(
                        text("UPDATE knowledge_documents SET status = 'inactive', updated_at = NOW() WHERE id = :id"),
                        {"id": db_id},
                    )
                    await conn.execute(
                        text("DELETE FROM rule_chunks WHERE document_id = :id"),
                        {"id": db_id},
                    )
                    print(f"  [DEACTIVATED] {db_id}")

    await engine.dispose()
    print(
        f"[rag:ingest] Done. docs={len(docs)} total_chunks={total_chunks}"
        + ("" if dry_run else f" ingested={ingested} skipped={skipped}")
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest Shackles knowledge base into pgvector.")
    parser.add_argument("--dry-run", action="store_true", help="Parse and chunk without calling Gemini or DB.")
    parser.add_argument("--init-schema", action="store_true", help="Run sql/rag_init.sql first.")
    parser.add_argument("--force", action="store_true", help="Re-embed unchanged documents.")
    args = parser.parse_args()
    asyncio.run(_ingest(dry_run=args.dry_run, force=args.force, init_schema=args.init_schema))


if __name__ == "__main__":
    main()
