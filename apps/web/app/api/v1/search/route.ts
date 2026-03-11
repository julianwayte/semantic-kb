import { NextRequest, NextResponse } from 'next/server'
import { validateWithRateLimit } from '@/lib/api-keys'
import { semanticSearch, logSearch } from '@/lib/search'
import { rateLimitHeaders } from '@/lib/rate-limit'
import { withCors, corsOptions } from '@/lib/cors'
import type { SearchRequest } from '@/lib/types'

export function OPTIONS() { return corsOptions() }

export async function POST(req: NextRequest) {
  const [auth, err] = await validateWithRateLimit(req.headers.get('authorization'), 'search', 'search')
  if (err) return err

  let body: SearchRequest
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!body.query?.trim()) {
    return NextResponse.json({ error: 'query is required' }, { status: 400 })
  }

  try {
    const { results, latencyMs } = await semanticSearch({
      query: body.query,
      orgId: auth.orgId,
      categories: body.categories,
      sourceId: body.source_id,
      limit: body.limit,
      threshold: body.threshold,
    })

    const queryId = await logSearch({
      orgId: auth.orgId,
      query: body.query,
      mode: 'search',
      resultsCount: results.length,
      latencyMs,
      apiKeyId: auth.keyId,
    })

    return withCors(NextResponse.json({ results, query_id: queryId }))
  } catch (err) {
    console.error('[search]', err)
    return withCors(NextResponse.json({ error: 'Search failed' }, { status: 500 }))
  }
}
