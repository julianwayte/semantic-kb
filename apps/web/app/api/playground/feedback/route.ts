import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'

export async function POST(req: NextRequest) {
  const user = await requireServerUser()
  const body = await req.json()
  if (!body.query_id || !body.feedback) return NextResponse.json({ error: 'Missing fields' }, { status: 400 })

  const db = getDb()
  await db.update('search_logs', { id: body.query_id, org_id: user.orgId }, { feedback: body.feedback })

  return NextResponse.json({ ok: true })
}
