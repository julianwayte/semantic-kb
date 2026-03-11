/**
 * GET  /api/internal/team/invites  — List pending invites for the org
 * POST /api/internal/team/invites  — Create a new team invite
 *
 * Invite flow:
 * 1. Owner/admin POSTs { email, role } → gets back { invite_url }
 * 2. They share the URL with the invitee
 * 3. Invitee visits /invite/[token] → accepts (joins org if logged in)
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { randomBytes } from 'crypto'

export async function GET() {
  const user = await requireServerUser()
  const db = getDb()

  const invites = await db.sql<{
    id: string; email: string; role: string; expires_at: string
    accepted_at: string | null; created_at: string
  }>(
    `SELECT id, email, role, expires_at, accepted_at, created_at
     FROM team_invites
     WHERE org_id = $1 AND expires_at > now()
     ORDER BY created_at DESC`,
    [user.orgId],
  )

  return NextResponse.json({ invites })
}

export async function POST(req: NextRequest) {
  const user = await requireServerUser()

  if (!['owner', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Only owners and admins can invite members' }, { status: 403 })
  }

  const { email, role = 'member' } = await req.json()

  if (!email?.trim()) return NextResponse.json({ error: 'email is required' }, { status: 400 })
  if (!['admin', 'member', 'viewer'].includes(role)) {
    return NextResponse.json({ error: 'role must be admin, member, or viewer' }, { status: 400 })
  }

  const db = getDb()
  const token = randomBytes(32).toString('hex')
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  await db.insert('team_invites', {
    org_id:     user.orgId,
    email:      email.trim().toLowerCase(),
    role,
    token,
    created_by: user.id,
  })

  return NextResponse.json({
    ok: true,
    invite_url: `${appUrl}/invite/${token}`,
    email,
    role,
    expires_in: '7 days',
  }, { status: 201 })
}

export async function DELETE(req: NextRequest) {
  const user = await requireServerUser()

  if (!['owner', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  await getDb().delete('team_invites', { id, org_id: user.orgId })
  return NextResponse.json({ ok: true })
}
