import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { semanticSearch, logSearch } from '@/lib/search'
import { synthesizeAnswer } from '@/lib/ai'

export async function POST(req: NextRequest) {
  const user = await requireServerUser()
  const body = await req.json()
  if (!body.question?.trim()) return NextResponse.json({ error: 'question required' }, { status: 400 })

  try {
    const start = Date.now()

    const { results } = await semanticSearch({
      query: body.question,
      orgId: user.orgId,
      categories: body.categories,
      limit: 8,
      threshold: 0.65,
    })

    const db = getDb()
    const org = await db.selectOne<{ name: string }>('organizations', { where: { id: user.orgId } })

    const answer = await synthesizeAnswer({
      question: body.question,
      chunks: results,
      companyName: org?.name,
    })

    const latencyMs = Date.now() - start
    const queryId = await logSearch({
      orgId: user.orgId,
      query: body.question,
      mode: 'ask',
      resultsCount: results.length,
      latencyMs,
    })

    return NextResponse.json({ ...answer, query_id: queryId })
  } catch (err) {
    console.error('[playground/ask]', err)
    return NextResponse.json({ error: 'Answer generation failed' }, { status: 500 })
  }
}
