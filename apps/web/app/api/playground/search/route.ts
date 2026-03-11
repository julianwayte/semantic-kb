import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { semanticSearch, logSearch } from '@/lib/search'

export async function POST(req: NextRequest) {
  const user = await requireServerUser()
  const body = await req.json()
  if (!body.query?.trim()) return NextResponse.json({ error: 'query required' }, { status: 400 })

  try {
    const { results, latencyMs } = await semanticSearch({
      query: body.query,
      orgId: user.orgId,
      categories: body.categories,
      limit: body.limit || 8,
    })

    const queryId = await logSearch({
      orgId: user.orgId,
      query: body.query,
      mode: 'search',
      resultsCount: results.length,
      latencyMs,
    })

    return NextResponse.json({ results, query_id: queryId })
  } catch (err) {
    console.error('[playground/search]', err)
    return NextResponse.json({ error: 'Search failed' }, { status: 500 })
  }
}
