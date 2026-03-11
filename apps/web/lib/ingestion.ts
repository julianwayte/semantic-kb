import { getDb } from './db'
import { parseDocument } from './parsers'
import { chunkDocument } from './chunker'
import { embedBatch } from './embedding'
import type { DocCategory } from './types'

export interface IngestOptions {
  orgId: string
  documentId: string
  jobId: string
}

export async function runIngestionPipeline(opts: IngestOptions): Promise<void> {
  const db = getDb()
  const { orgId, documentId, jobId } = opts

  await db.update('ingestion_jobs', { id: jobId }, {
    status: 'running',
    started_at: new Date().toISOString(),
  })

  try {
    const doc = await db.selectOne<{
      id: string; title: string; content_raw: string | null; category: string
      file_type: string | null; url: string | null; status: string
    }>('documents', { where: { id: documentId } })

    if (!doc) throw new Error('Document not found')

    await db.update('documents', { id: documentId }, { status: 'processing' })

    // Parse
    let parsedText = doc.content_raw || ''
    if (doc.file_type === 'pdf' && doc.content_raw) {
      const parsed = await parseDocument(Buffer.from(doc.content_raw), 'pdf', doc.url ?? undefined)
      parsedText = parsed.text
    } else if (doc.file_type === 'html') {
      const parsed = await parseDocument(parsedText, 'html', doc.url ?? undefined)
      parsedText = parsed.text
    } else if (doc.file_type === 'yaml' || doc.file_type === 'json') {
      const parsed = await parseDocument(parsedText, doc.file_type, doc.url ?? undefined)
      parsedText = parsed.text
    }

    const wordCount = parsedText.split(/\s+/).filter(Boolean).length

    // Chunk
    const chunks = chunkDocument(parsedText, doc.category as DocCategory, doc.title)

    await db.update('ingestion_jobs', { id: jobId }, { chunks_total: chunks.length })

    // Delete existing chunks (re-ingestion case)
    await db.delete('document_chunks', { document_id: documentId })

    // Embed + store in batches
    const EMBED_BATCH = 50
    let chunksDone = 0

    for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
      const batch = chunks.slice(i, i + EMBED_BATCH)
      const embeddings = await embedBatch(batch.map(c => c.content))

      const rows = batch.map((chunk, idx) => ({
        org_id: orgId,
        document_id: documentId,
        chunk_index: chunk.chunk_index,
        content: chunk.content,
        token_count: chunk.token_count,
        embedding: `[${embeddings[idx].join(',')}]`,
        metadata: chunk.metadata,
      }))

      await db.insertMany('document_chunks', rows)

      chunksDone += batch.length
      await db.update('ingestion_jobs', { id: jobId }, { chunks_done: chunksDone })
    }

    await db.update('documents', { id: documentId }, {
      status: 'ready',
      word_count: wordCount,
      updated_at: new Date().toISOString(),
    })

    await db.update('ingestion_jobs', { id: jobId }, {
      status: 'done',
      chunks_done: chunks.length,
      finished_at: new Date().toISOString(),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)

    await db.update('documents', { id: documentId }, {
      status: 'error',
      error_msg: message,
    })
    await db.update('ingestion_jobs', { id: jobId }, {
      status: 'failed',
      error: message,
      finished_at: new Date().toISOString(),
    })

    throw err
  }
}

export async function createAndIngestDocument(opts: {
  orgId: string
  title: string
  content: string
  category: DocCategory
  fileType?: string
  sourceId?: string
  url?: string
  metadata?: Record<string, unknown>
}) {
  const db = getDb()
  const { orgId, title, content, category, fileType = 'md', sourceId, url, metadata } = opts

  const doc = await db.insert<{ id: string }>('documents', {
    org_id: orgId,
    source_id: sourceId ?? null,
    title,
    content_raw: content,
    category,
    file_type: fileType,
    url: url ?? null,
    metadata: metadata ?? {},
    status: 'pending',
  })

  const job = await db.insert<{ id: string }>('ingestion_jobs', {
    org_id: orgId,
    document_id: doc.id,
    status: 'queued',
  })

  runIngestionPipeline({ orgId, documentId: doc.id, jobId: job.id }).catch(console.error)

  return { documentId: doc.id, jobId: job.id }
}

/**
 * Re-ingest an existing document — creates a new job and runs the pipeline again.
 * Optionally updates the raw content if provided (e.g. after pulling fresh from GitHub).
 */
export async function reingestDocument(opts: {
  orgId: string
  documentId: string
  newContent?: string
  newTitle?: string
}): Promise<{ jobId: string }> {
  const db = getDb()
  const { orgId, documentId, newContent, newTitle } = opts

  const updates: Record<string, unknown> = { status: 'pending', error_msg: null }
  if (newContent !== undefined) updates.content_raw = newContent
  if (newTitle !== undefined) updates.title = newTitle

  await db.update('documents', { id: documentId, org_id: orgId }, updates)

  const job = await db.insert<{ id: string }>('ingestion_jobs', {
    org_id: orgId,
    document_id: documentId,
    status: 'queued',
  })

  runIngestionPipeline({ orgId, documentId, jobId: job.id }).catch(console.error)

  return { jobId: job.id }
}
