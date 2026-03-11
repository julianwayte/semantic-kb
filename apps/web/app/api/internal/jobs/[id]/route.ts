import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await requireServerUser()
  const { id } = await params
  const db = getDb()

  const data = await db.selectOne('ingestion_jobs', { where: { id, org_id: user.orgId } })
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  return NextResponse.json(data)
}
