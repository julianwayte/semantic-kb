-- ─────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────
-- Pattern: authenticated users see only their org's data.
-- API routes use the service role key and bypass RLS, but
-- enforce org_id filtering in application code via the
-- validated API key → org_id mapping.

ALTER TABLE organizations      ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys           ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_sources   ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents          ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_chunks    ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingestion_jobs     ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_logs        ENABLE ROW LEVEL SECURITY;

-- Helper: get the caller's org_id from their profile
CREATE OR REPLACE FUNCTION auth_org_id()
RETURNS UUID LANGUAGE sql STABLE AS $$
  SELECT org_id FROM user_profiles WHERE id = auth.uid();
$$;

-- organizations: members can read their own org
CREATE POLICY "org_select" ON organizations
  FOR SELECT USING (id = auth_org_id());

CREATE POLICY "org_update" ON organizations
  FOR UPDATE USING (id = auth_org_id());

-- user_profiles
CREATE POLICY "profile_select" ON user_profiles
  FOR SELECT USING (org_id = auth_org_id());

CREATE POLICY "profile_insert_self" ON user_profiles
  FOR INSERT WITH CHECK (id = auth.uid());

-- api_keys
CREATE POLICY "apikey_select" ON api_keys
  FOR SELECT USING (org_id = auth_org_id());

CREATE POLICY "apikey_insert" ON api_keys
  FOR INSERT WITH CHECK (org_id = auth_org_id());

CREATE POLICY "apikey_delete" ON api_keys
  FOR DELETE USING (org_id = auth_org_id());

-- document_sources
CREATE POLICY "source_select" ON document_sources
  FOR SELECT USING (org_id = auth_org_id());

CREATE POLICY "source_insert" ON document_sources
  FOR INSERT WITH CHECK (org_id = auth_org_id());

CREATE POLICY "source_update" ON document_sources
  FOR UPDATE USING (org_id = auth_org_id());

CREATE POLICY "source_delete" ON document_sources
  FOR DELETE USING (org_id = auth_org_id());

-- documents
CREATE POLICY "document_select" ON documents
  FOR SELECT USING (org_id = auth_org_id());

CREATE POLICY "document_insert" ON documents
  FOR INSERT WITH CHECK (org_id = auth_org_id());

CREATE POLICY "document_update" ON documents
  FOR UPDATE USING (org_id = auth_org_id());

CREATE POLICY "document_delete" ON documents
  FOR DELETE USING (org_id = auth_org_id());

-- document_chunks
CREATE POLICY "chunk_select" ON document_chunks
  FOR SELECT USING (org_id = auth_org_id());

-- ingestion_jobs
CREATE POLICY "job_select" ON ingestion_jobs
  FOR SELECT USING (org_id = auth_org_id());

-- search_logs
CREATE POLICY "log_select" ON search_logs
  FOR SELECT USING (org_id = auth_org_id());
