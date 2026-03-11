import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { TeamClient } from './client'
import { getLimits } from '@/lib/plan-limits'

export default async function TeamPage() {
  const user = await requireServerUser()
  const db = getDb()

  const provider = process.env.DB_PROVIDER ?? 'supabase'
  const emailJoin = provider === 'postgres'
    ? `JOIN users u ON u.id = up.id`
    : `JOIN auth.users u ON u.id = up.id`

  const [members, invites, org] = await Promise.all([
    db.sql<{ id: string; email: string; role: string; created_at: string }>(
      `SELECT up.id, u.email, up.role, up.created_at
       FROM user_profiles up
       ${emailJoin}
       WHERE up.org_id = $1
       ORDER BY up.created_at ASC`,
      [user.orgId],
    ),
    db.sql<{ id: string; email: string; role: string; expires_at: string; created_at: string }>(
      `SELECT id, email, role, expires_at, created_at
       FROM team_invites
       WHERE org_id = $1 AND expires_at > now() AND accepted_at IS NULL
       ORDER BY created_at DESC`,
      [user.orgId],
    ),
    db.selectOne<{ plan: string }>('organizations', { where: { id: user.orgId } }),
  ])

  const limits = getLimits(org?.plan ?? 'free')

  return (
    <TeamClient
      members={members}
      invites={invites}
      currentUserId={user.id}
      currentRole={user.role}
      plan={org?.plan ?? 'free'}
      memberLimit={limits.teamMembers}
    />
  )
}
