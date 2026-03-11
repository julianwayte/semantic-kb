-- ─────────────────────────────────────────────────────────────────────────────
-- Semantic KB — Standalone PostgreSQL Schema
-- Use this instead of supabase/migrations/ when running on self-hosted Postgres.
--
-- Differences from the Supabase schema:
--   - Adds `users` and `sessions` tables (Supabase provides these via auth.users)
--   - RLS is replaced with application-level org isolation (every query filters by org_id)
--   - No auth.uid() references
--   - Adds `password_hash` to users
-- ─────────────────────────────────────────────────────────────────────────────

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;

-- ─────────────────────────────────────────
-- Users (replaces Supabase auth.users)
-- ─────────────────────────────────────────
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────
-- Organizations
-- ─────────────────────────────────────────
CREATE TABLE organizations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  slug        TEXT UNIQUE NOT NULL,
  plan        TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','starter','pro','enterprise')),
  settings    JSONB NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────
-- User profiles
-- ─────────────────────────────────────────
CREATE TABLE user_profiles (
  id          UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role        TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member','viewer')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────
-- API Keys
-- ─────────────────────────────────────────
CREATE TABLE api_keys (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  key_hash    TEXT NOT NULL UNIQUE,
  key_prefix  TEXT NOT NULL,
  scopes      TEXT[] NOT NULL DEFAULT '{search}',
  last_used   TIMESTAMPTZ,
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  UUID REFERENCES users(id)
);

-- ─────────────────────────────────────────
-- Document Sources
-- ─────────────────────────────────────────
CREATE TABLE document_sources (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL CHECK (category IN ('kb_article','product_docs','sdk','swagger','best_practices')),
  description TEXT,
  metadata    JSONB NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────
-- Documents
-- ─────────────────────────────────────────
CREATE TABLE documents (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source_id   UUID REFERENCES document_sources(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  content_raw TEXT,
  url         TEXT,
  file_path   TEXT,
  file_type   TEXT CHECK (file_type IN ('md','txt','html','pdf','yaml','json')),
  category    TEXT NOT NULL CHECK (category IN ('kb_article','product_docs','sdk','swagger','best_practices')),
  metadata    JSONB NOT NULL DEFAULT '{}',
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','ready','error')),
  word_count  INT,
  error_msg   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────
-- Document Chunks + Embeddings
-- ─────────────────────────────────────────
CREATE TABLE document_chunks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  content     TEXT NOT NULL,
  token_count INT,
  embedding   VECTOR(3072),
  metadata    JSONB NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX document_chunks_embedding_idx
  ON document_chunks
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX document_chunks_org_id_idx     ON document_chunks (org_id);
CREATE INDEX document_chunks_document_id_idx ON document_chunks (document_id);

-- ─────────────────────────────────────────
-- Ingestion Jobs
-- ─────────────────────────────────────────
CREATE TABLE ingestion_jobs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  document_id   UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed')),
  chunks_total  INT,
  chunks_done   INT NOT NULL DEFAULT 0,
  error         TEXT,
  started_at    TIMESTAMPTZ,
  finished_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────
-- Search / Ask Logs
-- ─────────────────────────────────────────
CREATE TABLE search_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  query           TEXT NOT NULL,
  mode            TEXT NOT NULL DEFAULT 'search' CHECK (mode IN ('search','ask')),
  results_count   INT,
  latency_ms      INT,
  feedback        TEXT CHECK (feedback IN ('helpful','not_helpful')),
  api_key_id      UUID REFERENCES api_keys(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────
-- updated_at trigger
-- ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

CREATE TRIGGER users_updated_at              BEFORE UPDATE ON users              FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER organizations_updated_at      BEFORE UPDATE ON organizations      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER document_sources_updated_at   BEFORE UPDATE ON document_sources   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER documents_updated_at          BEFORE UPDATE ON documents          FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─────────────────────────────────────────
-- match_chunks() — vector similarity search
-- ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION match_chunks(
  query_embedding    VECTOR(3072),
  match_threshold    FLOAT,
  match_count        INT,
  filter_org_id      UUID,
  filter_categories  TEXT[] DEFAULT NULL,
  filter_source_id   UUID   DEFAULT NULL
)
RETURNS TABLE (
  id          UUID,
  document_id UUID,
  content     TEXT,
  metadata    JSONB,
  similarity  FLOAT,
  doc_title   TEXT,
  doc_url     TEXT,
  category    TEXT
)
LANGUAGE sql STABLE AS $$
  SELECT
    dc.id,
    dc.document_id,
    dc.content,
    dc.metadata,
    1 - (dc.embedding <=> query_embedding) AS similarity,
    d.title AS doc_title,
    d.url   AS doc_url,
    d.category
  FROM document_chunks dc
  JOIN documents d ON d.id = dc.document_id
  WHERE
    dc.org_id = filter_org_id
    AND d.status = 'ready'
    AND (filter_categories IS NULL OR d.category = ANY(filter_categories))
    AND (filter_source_id IS NULL OR d.source_id = filter_source_id)
    AND (1 - (dc.embedding <=> query_embedding)) > match_threshold
  ORDER BY dc.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- ─────────────────────────────────────────
-- get_usage_stats()
-- ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_usage_stats(
  p_org_id   UUID,
  p_period   TEXT
)
RETURNS TABLE (
  search_count     BIGINT,
  ask_count        BIGINT,
  document_count   BIGINT,
  chunk_count      BIGINT
)
LANGUAGE sql STABLE AS $$
  SELECT
    COUNT(*) FILTER (WHERE sl.mode = 'search') AS search_count,
    COUNT(*) FILTER (WHERE sl.mode = 'ask')    AS ask_count,
    (SELECT COUNT(*) FROM documents d WHERE d.org_id = p_org_id AND d.status = 'ready') AS document_count,
    (SELECT COUNT(*) FROM document_chunks dc WHERE dc.org_id = p_org_id)                AS chunk_count
  FROM search_logs sl
  WHERE sl.org_id = p_org_id
    AND to_char(sl.created_at, 'YYYY-MM') = p_period;
$$;
