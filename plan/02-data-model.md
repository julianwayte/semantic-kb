# Data Model

## Supabase / PostgreSQL Schema

### organizations
```sql
CREATE TABLE organizations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  slug        TEXT UNIQUE NOT NULL,          -- used in API paths
  plan        TEXT DEFAULT 'free',           -- free | starter | pro | enterprise
  created_at  TIMESTAMPTZ DEFAULT now(),
  settings    JSONB DEFAULT '{}'
);
```

### users (extends Supabase auth.users)
```sql
CREATE TABLE user_profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id),
  org_id      UUID REFERENCES organizations(id),
  role        TEXT DEFAULT 'member',         -- owner | admin | member | viewer
  created_at  TIMESTAMPTZ DEFAULT now()
);
```

### api_keys
```sql
CREATE TABLE api_keys (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID REFERENCES organizations(id),
  name        TEXT NOT NULL,
  key_hash    TEXT NOT NULL UNIQUE,          -- SHA-256 of the actual key
  key_prefix  TEXT NOT NULL,                -- first 8 chars shown in UI
  scopes      TEXT[] DEFAULT '{search}',    -- search | ingest | admin
  last_used   TIMESTAMPTZ,
  expires_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT now(),
  created_by  UUID REFERENCES auth.users(id)
);
```

### document_sources
```sql
-- A logical grouping: e.g. "v2 API Docs", "SDK Reference"
CREATE TABLE document_sources (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID REFERENCES organizations(id),
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,  -- kb_article | product_docs | sdk | swagger | best_practices
  description TEXT,
  metadata    JSONB DEFAULT '{}',
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);
```

### documents
```sql
CREATE TABLE documents (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID REFERENCES organizations(id),
  source_id   UUID REFERENCES document_sources(id),
  title       TEXT NOT NULL,
  content_raw TEXT,                          -- original text before chunking
  url         TEXT,                          -- source URL if scraped
  file_path   TEXT,                          -- Supabase Storage path if uploaded
  file_type   TEXT,                          -- md | html | pdf | yaml | json | txt
  category    TEXT NOT NULL,                 -- mirrors source category
  metadata    JSONB DEFAULT '{}',            -- version, tags, author, etc.
  status      TEXT DEFAULT 'pending',        -- pending | processing | ready | error
  word_count  INT,
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);
```

### document_chunks
```sql
-- Enable pgvector
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE document_chunks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID REFERENCES organizations(id),
  document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  content     TEXT NOT NULL,
  token_count INT,
  embedding   VECTOR(3072),                  -- text-embedding-3-large dimension
  metadata    JSONB DEFAULT '{}',            -- section headers, page num, etc.
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- HNSW index for fast ANN search
CREATE INDEX ON document_chunks
  USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Filter index for tenant isolation
CREATE INDEX ON document_chunks (org_id);
```

### search_logs
```sql
CREATE TABLE search_logs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        UUID REFERENCES organizations(id),
  query         TEXT NOT NULL,
  query_embedding VECTOR(3072),
  results_count INT,
  latency_ms    INT,
  feedback      TEXT,                        -- helpful | not_helpful | null
  api_key_id    UUID REFERENCES api_keys(id),
  created_at    TIMESTAMPTZ DEFAULT now()
);
```

### ingestion_jobs
```sql
CREATE TABLE ingestion_jobs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        UUID REFERENCES organizations(id),
  document_id   UUID REFERENCES documents(id),
  status        TEXT DEFAULT 'queued',       -- queued | running | done | failed
  chunks_total  INT,
  chunks_done   INT DEFAULT 0,
  error         TEXT,
  started_at    TIMESTAMPTZ,
  finished_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT now()
);
```

## Row Level Security Policies

```sql
-- Documents: users only see their org's data
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_isolation" ON documents
  USING (org_id = (SELECT org_id FROM user_profiles WHERE id = auth.uid()));

-- Same pattern for: document_sources, document_chunks, api_keys, search_logs
-- API routes use service role key internally, validate org from api_key_hash
```

## Document Categories (Enum Values)
| Value | Description |
|-------|-------------|
| `kb_article` | Support / knowledge base articles |
| `product_docs` | Product user documentation |
| `sdk` | SDK reference docs, code samples |
| `swagger` | OpenAPI / Swagger API specifications |
| `best_practices` | Guides, how-tos, architectural recommendations |
