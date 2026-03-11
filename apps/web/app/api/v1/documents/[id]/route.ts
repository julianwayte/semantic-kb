import { NextRequest, NextResponse } from 'next/server'
import { validateApiKey, hasScope } from '@/lib/api-keys'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await validateApiKey(req.headers.get('authorization'))
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('documents')
    .select('id, title, category, url, metadata, status, word_count, created_at, updated_at, content_raw')
    .eq('id', id)
    .eq('org_id', auth.orgId)
    .single()

  if (error || !data) return NextResponse.json({ error: 'Document not found' }, { status: 404 })

  return NextResponse.json(data)
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await validateApiKey(req.headers.get('authorization'))
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasScope(auth.scopes, 'ingest')) {
    return NextResponse.json({ error: 'Insufficient scope' }, { status: 403 })
  }

  const { id } = await params
  const supabase = createServiceClient()

  // Chunks are deleted via ON DELETE CASCADE
  const { error } = await supabase
    .from('documents')
    .delete()
    .eq('id', id)
    .eq('org_id', auth.orgId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}
