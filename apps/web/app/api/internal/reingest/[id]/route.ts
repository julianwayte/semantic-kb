/**
 * GET  /api/internal/reingest/[id]  — Cost estimate for re-ingesting a document
 * POST /api/internal/reingest/[id]  — Trigger re-ingestion of an existing document
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { reingestDocument } from '@/lib/ingestion'

// OpenAI text-embedding-3-large pricing (per 1M tokens, as of 2025)
const EMBEDDING_COST_PER_M_TOKENS = 0.13
const AVG_TOKENS_PER_WORD = 1.35

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const user = await requireServerUser()
  const db = getDb()

  const [doc, chunkCount] = await Promise.all([
    db.selectOne<{ id: string; title: string; word_count: number | null; status: string }>(
      'documents',
      { where: { id, org_id: user.orgId } },
    ),
    db.count('document_chunks', { document_id: id }),
  ])

  if (!doc) return NextResponse.json({ error: 'Document not found' }, { status: 404 })

  const wordCount = doc.word_count ?? 0
  const estimatedTokens = Math.ceil(wordCount * AVG_TOKENS_PER_WORD)
  const estimatedCostUsd = (estimatedTokens / 1_000_000) * EMBEDDING_COST_PER_M_TOKENS

  return NextResponse.json({
    document_id: id,
    title: doc.title,
    status: doc.status,
    word_count: wordCount,
    current_chunk_count: chunkCount,
    estimated_tokens: estimatedTokens,
    estimated_cost_usd: parseFloat(estimatedCostUsd.toFixed(6)),
    cost_note: 'Estimate based on word count × 1.35 tokens/word at $0.13/1M tokens (text-embedding-3-large)',
  })
}

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const user = await requireServerUser()
  const db = getDb()

  const doc = await db.selectOne<{ id: string; status: string }>(
    'documents',
    { where: { id, org_id: user.orgId } },
  )
  if (!doc) return NextResponse.json({ error: 'Document not found' }, { status: 404 })

  if (doc.status === 'processing') {
    return NextResponse.json({ error: 'Document is already being processed' }, { status: 409 })
  }

  try {
    const { jobId } = await reingestDocument({ orgId: user.orgId, documentId: id })
    return NextResponse.json({ ok: true, job_id: jobId }, { status: 202 })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
