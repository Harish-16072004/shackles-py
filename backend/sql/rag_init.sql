-- Standalone idempotent setup script for RAG vector storage (mirrors shackles-next prisma/sql/rag_init.sql).
-- Kept outside alembic/versions/ so Alembic schema diffs stay clean.
-- Run against PostgreSQL 16+ with pgvector installed via:
--   .\.venv\Scripts\python.exe scripts\rag_ingest.py --init-schema

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS knowledge_documents (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  source_path  TEXT NOT NULL UNIQUE,
  source_type  TEXT NOT NULL CHECK (source_type IN ('pdf', 'markdown', 'json')),
  event_slug   TEXT,
  content_hash TEXT NOT NULL,
  version      INTEGER NOT NULL DEFAULT 1,
  status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rule_chunks (
  id          BIGSERIAL PRIMARY KEY,
  document_id TEXT REFERENCES knowledge_documents(id) ON DELETE CASCADE,
  event_slug  TEXT NOT NULL,
  source_file TEXT NOT NULL,
  doc_title   TEXT NOT NULL,
  section     TEXT NOT NULL,
  page_number INTEGER,
  chunk_index INTEGER,
  content     TEXT NOT NULL,
  embedding   vector(768) NOT NULL,
  metadata    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS rule_chunks_embedding_idx
  ON rule_chunks
  USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS rule_chunks_document_id_idx
  ON rule_chunks (document_id);

CREATE INDEX IF NOT EXISTS rule_chunks_event_slug_idx
  ON rule_chunks (event_slug);

CREATE INDEX IF NOT EXISTS rule_chunks_document_chunk_idx
  ON rule_chunks (document_id, chunk_index);

CREATE INDEX IF NOT EXISTS knowledge_documents_status_idx
  ON knowledge_documents (status);
