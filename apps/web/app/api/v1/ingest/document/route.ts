import { NextRequest, NextResponse } from 'next/server'
import { validateWithRateLimit } from '@/lib/api-keys'
import { createAndIngestDocument } from '@/lib/ingestion'
import type { IngestDocumentRequest } from '@/lib/types'

const VALID_CATEGORIES = ['kb_article', 'product_docs', 'sdk', 'swagger', 'best_practices']

export async function POST(req: NextRequest) {
  const [auth, err] = await validateWithRateLimit(req.headers.get('authorization'), 'ingest', 'ingest')
  if (err) return err

  let body: IngestDocumentRequest
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!body.title?.trim()) return NextResponse.json({ error: 'title is required' }, { status: 400 })
  if (!body.content?.trim()) return NextResponse.json({ error: 'content is required' }, { status: 400 })
  if (!VALID_CATEGORIES.includes(body.category)) {
    return NextResponse.json({ error: `category must be one of: ${VALID_CATEGORIES.join(', ')}` }, { status: 400 })
  }

  try {
    const { documentId, jobId } = await createAndIngestDocument({
      orgId: auth.orgId,
      title: body.title,
      content: body.content,
      category: body.category,
      sourceId: body.source_id,
      url: body.url,
      metadata: body.metadata,
    })

    return NextResponse.json({ document_id: documentId, job_id: jobId, status: 'queued' }, { status: 202 })
  } catch (err) {
    console.error('[ingest/document]', err)
    return NextResponse.json({ error: 'Ingestion failed' }, { status: 500 })
  }
}
