import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { generateApiKey } from '@/lib/api-keys'

export async function POST(req: NextRequest) {
  const user = await requireServerUser()

  if (!['owner', 'admin'].includes(user.role)) {
    return NextResponse.json({ error: 'Only admins can create API keys' }, { status: 403 })
  }

  const body = await req.json()
  const { key, hash, prefix } = generateApiKey()
  const db = getDb()

  const record = await db.insert('api_keys', {
    org_id: user.orgId,
    name: body.name,
    key_hash: hash,
    key_prefix: prefix,
    scopes: body.scopes || ['search'],
    created_by: user.id,
  })

  return NextResponse.json({ key, record }, { status: 201 })
}
