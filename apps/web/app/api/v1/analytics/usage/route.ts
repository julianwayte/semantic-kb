import { NextRequest, NextResponse } from 'next/server'
import { validateApiKey, hasScope } from '@/lib/api-keys'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET(req: NextRequest) {
  const auth = await validateApiKey(req.headers.get('authorization'))
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasScope(auth.scopes, 'admin')) {
    return NextResponse.json({ error: 'Insufficient scope — requires admin scope' }, { status: 403 })
  }

  const url = new URL(req.url)
  const period = url.searchParams.get('period') || new Date().toISOString().slice(0, 7) // YYYY-MM

  const supabase = createServiceClient()

  const { data, error } = await supabase.rpc('get_usage_stats', {
    p_org_id: auth.orgId,
    p_period: period,
  })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const stats = data?.[0] || { search_count: 0, ask_count: 0, document_count: 0, chunk_count: 0 }

  return NextResponse.json({ period, ...stats })
}
