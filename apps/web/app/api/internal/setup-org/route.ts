import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'

// Called during Supabase-mode signup only (postgres mode handles this in /api/auth/signup)
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body?.name || !body?.slug || !body?.userId) {
    return NextResponse.json({ error: 'name, slug, userId required' }, { status: 400 })
  }

  const db = getDb()

  const org = await db.insert<{ id: string }>('organizations', {
    name: body.name,
    slug: body.slug,
  })

  await db.insert('user_profiles', {
    id: body.userId,
    org_id: org.id,
    role: 'owner',
  })

  return NextResponse.json({ org_id: org.id }, { status: 201 })
}
