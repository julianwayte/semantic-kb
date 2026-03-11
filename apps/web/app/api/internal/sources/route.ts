import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'

export async function POST(req: NextRequest) {
  const user = await requireServerUser()
  const body = await req.json()

  if (!body?.name || !body?.category) {
    return NextResponse.json({ error: 'name and category required' }, { status: 400 })
  }

  const db = getDb()
  const data = await db.insert('document_sources', {
    org_id: user.orgId,
    name: body.name,
    category: body.category,
    description: body.description || null,
    metadata: body.metadata || {},
  })

  return NextResponse.json(data, { status: 201 })
}
