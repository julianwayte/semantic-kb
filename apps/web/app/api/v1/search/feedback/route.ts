import { NextRequest, NextResponse } from 'next/server'
import { validateApiKey } from '@/lib/api-keys'
import { createServiceClient } from '@/lib/supabase/server'

export async function POST(req: NextRequest) {
  const auth = await validateApiKey(req.headers.get('authorization'))
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  if (!body?.query_id || !body?.feedback) {
    return NextResponse.json({ error: 'query_id and feedback required' }, { status: 400 })
  }
  if (!['helpful', 'not_helpful'].includes(body.feedback)) {
    return NextResponse.json({ error: 'Invalid feedback value' }, { status: 400 })
  }

  const supabase = createServiceClient()

  // Verify the log belongs to this org before updating
  const { error } = await supabase
    .from('search_logs')
    .update({ feedback: body.feedback })
    .eq('id', body.query_id)
    .eq('org_id', auth.orgId)

  if (error) return NextResponse.json({ error: 'Update failed' }, { status: 500 })

  return NextResponse.json({ ok: true })
}
