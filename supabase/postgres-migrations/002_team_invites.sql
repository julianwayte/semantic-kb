-- Team invites table (standalone Postgres — no RLS, no auth.users dependency)
CREATE TABLE IF NOT EXISTS team_invites (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email       TEXT        NOT NULL,
  role        TEXT        NOT NULL DEFAULT 'member'
                          CHECK (role IN ('admin', 'member', 'viewer')),
  token       TEXT        NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '7 days'),
  accepted_at TIMESTAMPTZ,
  created_by  UUID        REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS team_invites_org_id_idx ON team_invites(org_id);
CREATE INDEX IF NOT EXISTS team_invites_token_idx  ON team_invites(token);
CREATE INDEX IF NOT EXISTS team_invites_email_idx  ON team_invites(email);
