-- Team invites table
CREATE TABLE IF NOT EXISTS team_invites (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email       TEXT        NOT NULL,
  role        TEXT        NOT NULL DEFAULT 'member'
                          CHECK (role IN ('admin', 'member', 'viewer')),
  token       TEXT        NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '7 days'),
  accepted_at TIMESTAMPTZ,
  created_by  UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS team_invites_org_id_idx ON team_invites(org_id);
CREATE INDEX IF NOT EXISTS team_invites_token_idx  ON team_invites(token);
CREATE INDEX IF NOT EXISTS team_invites_email_idx  ON team_invites(email);

-- RLS
ALTER TABLE team_invites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "org members can view invites"
  ON team_invites FOR SELECT
  USING (org_id = auth_org_id());

CREATE POLICY "org admins can manage invites"
  ON team_invites FOR ALL
  USING (org_id = auth_org_id());
