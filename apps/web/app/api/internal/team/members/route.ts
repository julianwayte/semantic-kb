/**
 * GET    /api/internal/team/members  — List org members
 * DELETE /api/internal/team/members?id=<profileId>  — Remove a member
 * PATCH  /api/internal/team/members  — Update a member's role
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'

export async function GET() {
  const user = await requireServerUser()
  const db = getDb()

  // Works for both providers: Postgres mode uses `users` table; Supabase uses `auth.users`
  const provider = process.env.DB_PROVIDER ?? 'supabase'
  const emailJoin = provider === 'postgres'
    ? `JOIN users u ON u.id = up.id`
    : `JOIN auth.users u ON u.id = up.id`

  const members = await db.sql<{ id: string; email: string; role: string; created_at: string }>(
    `SELECT up.id, u.email, up.role, up.created_at
     FROM user_profiles up
     ${emailJoin}
     WHERE up.org_id = $1
     ORDER BY up.created_at ASC`,
    [user.orgId],
  )

  return NextResponse.json({ members })
}

export async function DELETE(req: NextRequest) {
  const user = await requireServerUser()

  if (!['owner', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const memberId = searchParams.get('id')
  if (!memberId) return NextResponse.json({ error: 'id required' }, { status: 400 })
  if (memberId === user.id) {
    return NextResponse.json({ error: 'Cannot remove yourself' }, { status: 400 })
  }

  // Verify target is in same org
  const db = getDb()
  const target = await db.selectOne('user_profiles', { where: { id: memberId, org_id: user.orgId } })
  if (!target) return NextResponse.json({ error: 'Member not found' }, { status: 404 })

  await db.delete('user_profiles', { id: memberId, org_id: user.orgId })
  return NextResponse.json({ ok: true })
}

export async function PATCH(req: NextRequest) {
  const user = await requireServerUser()

  if (!['owner', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 })
  }

  const { memberId, role } = await req.json()
  if (!memberId || !role) return NextResponse.json({ error: 'memberId and role required' }, { status: 400 })
  if (!['admin', 'member', 'viewer'].includes(role)) {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
  }
  if (memberId === user.id) {
    return NextResponse.json({ error: 'Cannot change your own role' }, { status: 400 })
  }

  const db = getDb()
  const target = await db.selectOne('user_profiles', { where: { id: memberId, org_id: user.orgId } })
  if (!target) return NextResponse.json({ error: 'Member not found' }, { status: 404 })

  await db.update('user_profiles', { id: memberId, org_id: user.orgId }, { role })
  return NextResponse.json({ ok: true })
}
