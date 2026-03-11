/**
 * DELETE /api/internal/settings/github
 * Remove the GitHub OAuth connection from the org's settings.
 */
import { NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'

export async function DELETE() {
  const user = await requireServerUser()
  const db = getDb()

  const org = await db.selectOne<{ settings: Record<string, unknown> }>(
    'organizations',
    { where: { id: user.orgId } },
  )

  const { github: _removed, ...rest } = org?.settings || {}
  await db.update('organizations', { id: user.orgId }, { settings: rest })

  return NextResponse.json({ ok: true })
}
