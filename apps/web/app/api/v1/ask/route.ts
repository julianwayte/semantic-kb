import { NextRequest, NextResponse } from 'next/server'
import { validateWithRateLimit } from '@/lib/api-keys'
import { semanticSearch, logSearch } from '@/lib/search'
import { synthesizeAnswer } from '@/lib/ai'
import { getDb } from '@/lib/db'
import { withCors, corsOptions } from '@/lib/cors'
import type { AskRequest } from '@/lib/types'

export function OPTIONS() { return corsOptions() }

export async function POST(req: NextRequest) {
  const [auth, err] = await validateWithRateLimit(req.headers.get('authorization'), 'ask', 'search')
  if (err) return err

  let body: AskRequest
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!body.question?.trim()) {
    return NextResponse.json({ error: 'question is required' }, { status: 400 })
  }

  try {
    const start = Date.now()

    const { results } = await semanticSearch({
      query: body.question,
      orgId: auth.orgId,
      categories: body.categories,
      limit: 8,
      threshold: 0.65,
    })

    const db = getDb()
    const org = await db.selectOne<{ name: string }>('organizations', { where: { id: auth.orgId } })

    const answer = await synthesizeAnswer({
      question: body.question,
      chunks: results,
      companyName: org?.name,
      context: body.context,
    })

    const latencyMs = Date.now() - start

    const queryId = await logSearch({
      orgId: auth.orgId,
      query: body.question,
      mode: 'ask',
      resultsCount: results.length,
      latencyMs,
      apiKeyId: auth.keyId,
    })

    return withCors(NextResponse.json({ ...answer, query_id: queryId }))
  } catch (err) {
    console.error('[ask]', err)
    return withCors(NextResponse.json({ error: 'Answer generation failed' }, { status: 500 }))
  }
}
