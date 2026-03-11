import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'

export async function PATCH(req: NextRequest) {
  const user = await requireServerUser()

  if (!['owner', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  const { name } = await req.json()
  if (!name?.trim()) return NextResponse.json({ error: 'name required' }, { status: 400 })

  const db = getDb()
  await db.update('organizations', { id: user.orgId }, { name: name.trim() })

  return NextResponse.json({ ok: true })
}
