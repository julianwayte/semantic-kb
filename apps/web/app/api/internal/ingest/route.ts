import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { createAndIngestDocument } from '@/lib/ingestion'
import type { DocCategory } from '@/lib/types'

export async function POST(req: NextRequest) {
  const user = await requireServerUser()
  const body = await req.json()
  const { title, content, category, sourceId, fileType, url, metadata } = body

  if (!title || !content || !category) {
    return NextResponse.json({ error: 'title, content, category required' }, { status: 400 })
  }

  try {
    const result = await createAndIngestDocument({
      orgId: user.orgId,
      title,
      content,
      category: category as DocCategory,
      fileType: fileType || 'md',
      sourceId,
      url,
      metadata,
    })
    return NextResponse.json({ document_id: result.documentId, job_id: result.jobId }, { status: 202 })
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
