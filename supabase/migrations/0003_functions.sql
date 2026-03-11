-- ─────────────────────────────────────────
-- Semantic search function
-- ─────────────────────────────────────────
-- Called via supabase.rpc('match_chunks', {...})
-- Uses cosine distance operator <=> from pgvector.
-- Returns chunks for a specific org above a similarity threshold.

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
LANGUAGE sql
SECURITY DEFINER   -- runs as the function owner (service role), bypasses RLS
STABLE
AS $$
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
-- Usage analytics helper
-- ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_usage_stats(
  p_org_id   UUID,
  p_period   TEXT  -- format: 'YYYY-MM'
)
RETURNS TABLE (
  search_count     BIGINT,
  ask_count        BIGINT,
  document_count   BIGINT,
  chunk_count      BIGINT
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT
    COUNT(*) FILTER (WHERE sl.mode = 'search') AS search_count,
    COUNT(*) FILTER (WHERE sl.mode = 'ask')    AS ask_count,
    (SELECT COUNT(*) FROM documents d WHERE d.org_id = p_org_id AND d.status = 'ready') AS document_count,
    (SELECT COUNT(*) FROM document_chunks dc WHERE dc.org_id = p_org_id) AS chunk_count
  FROM search_logs sl
  WHERE sl.org_id = p_org_id
    AND to_char(sl.created_at, 'YYYY-MM') = p_period;
$$;
