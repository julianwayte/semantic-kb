-- Dev seed: creates a demo org + document source
-- Run after migrations. Auth users must be created via Supabase dashboard or auth API.

INSERT INTO organizations (id, name, slug, plan)
VALUES (
  'a0000000-0000-0000-0000-000000000001',
  'Demo Company',
  'demo-company',
  'pro'
) ON CONFLICT DO NOTHING;

INSERT INTO document_sources (id, org_id, name, category, description)
VALUES (
  'b0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000001',
  'Sample KB Articles',
  'kb_article',
  'Seeded sample knowledge base articles'
) ON CONFLICT DO NOTHING;
