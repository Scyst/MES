-- PostgreSQL + pgvector migration for ToolBoxOS Local RAG (Ollama bge-m3:567m, 1024 dimensions)
-- Matches .env: OLLAMA_EMBED_MODEL=bge-m3:567m, EMBED_DIM=1024

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS rag_documents (
    id              BIGSERIAL PRIMARY KEY,
    source_path     TEXT NOT NULL UNIQUE,
    title           TEXT NOT NULL,
    category        VARCHAR(64) NOT NULL DEFAULT 'SOP',
    content_sha256  CHAR(64) NOT NULL,
    chunk_count     INTEGER NOT NULL DEFAULT 0,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rag_chunks (
    id              BIGSERIAL PRIMARY KEY,
    document_id     BIGINT NOT NULL REFERENCES rag_documents(id) ON DELETE CASCADE,
    chunk_index     INTEGER NOT NULL,
    section_title   TEXT NOT NULL DEFAULT '',
    content         TEXT NOT NULL,
    token_estimate  INTEGER NOT NULL DEFAULT 0,
    embedding       vector(1024) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (document_id, chunk_index)
);

-- Fast cosine similarity HNSW index for 1024-dim bge-m3 embeddings
CREATE INDEX IF NOT EXISTS idx_rag_chunks_embedding_hnsw
    ON rag_chunks
    USING hnsw (embedding vector_cosine_ops);
