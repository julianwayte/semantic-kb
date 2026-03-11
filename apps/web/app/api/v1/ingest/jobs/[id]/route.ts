import { NextRequest, NextResponse } from 'next/server'
import { validateApiKey } from '@/lib/api-keys'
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
    .from('ingestion_jobs')
    .select('*')
    .eq('id', id)
    .eq('org_id', auth.orgId) // enforce org isolation
    .single()

  if (error || !data) return NextResponse.json({ error: 'Job not found' }, { status: 404 })

  return NextResponse.json(data)
}
