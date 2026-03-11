import { NextRequest, NextResponse } from 'next/server'
import { validateApiKey, hasScope } from '@/lib/api-keys'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET(req: NextRequest) {
  const auth = await validateApiKey(req.headers.get('authorization'))
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('document_sources')
    .select('*, documents(count)')
    .eq('org_id', auth.orgId)
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Flatten document count
  const sources = data.map((s: Record<string, unknown>) => ({
    ...s,
    document_count: Array.isArray(s.documents)
      ? (s.documents[0] as { count: number })?.count ?? 0
      : 0,
    documents: undefined,
  }))

  return NextResponse.json({ sources })
}

export async function POST(req: NextRequest) {
  const auth = await validateApiKey(req.headers.get('authorization'))
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasScope(auth.scopes, 'ingest')) {
    return NextResponse.json({ error: 'Insufficient scope' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  if (!body?.name || !body?.category) {
    return NextResponse.json({ error: 'name and category required' }, { status: 400 })
  }

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('document_sources')
    .insert({
      org_id: auth.orgId,
      name: body.name,
      category: body.category,
      description: body.description || null,
      metadata: body.metadata || {},
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json(data, { status: 201 })
}
