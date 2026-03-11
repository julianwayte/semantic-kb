/**
 * PATCH /api/internal/github/config
 * Save or update the GitHub sync configuration for a document source.
 *
 * Body: { sourceId, repo, branch, path_pattern, webhook_secret? }
 *
 * Stores config in document_sources.metadata.github
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { randomBytes } from 'crypto'

export async function PATCH(req: NextRequest) {
  const user = await requireServerUser()
  const body = await req.json()
  const { sourceId, repo, branch, path_pattern } = body

  if (!sourceId || !repo || !branch || !path_pattern) {
    return NextResponse.json(
      { error: 'sourceId, repo, branch, and path_pattern are required' },
      { status: 400 },
    )
  }

  // Validate repo format: "owner/repo"
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    return NextResponse.json({ error: 'repo must be in "owner/repo" format' }, { status: 400 })
  }

  const db = getDb()

  // Verify source belongs to this org
  const source = await db.selectOne<{ id: string; metadata: Record<string, unknown> }>(
    'document_sources',
    { where: { id: sourceId, org_id: user.orgId } },
  )
  if (!source) return NextResponse.json({ error: 'Source not found' }, { status: 404 })

  // Generate a webhook secret if not provided or not already set
  const existingSecret = (source.metadata?.github as Record<string, unknown>)?.webhook_secret as string | undefined
  const webhookSecret = body.webhook_secret || existingSecret || randomBytes(32).toString('hex')

  await db.update('document_sources', { id: sourceId }, {
    metadata: {
      ...source.metadata,
      github: { repo, branch, path_pattern, webhook_secret: webhookSecret },
    },
    updated_at: new Date().toISOString(),
  })

  return NextResponse.json({
    ok: true,
    webhook_secret: webhookSecret,
    webhook_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/webhooks/github`,
  })
}

/**
 * DELETE /api/internal/github/config
 * Remove GitHub sync configuration from a source.
 */
export async function DELETE(req: NextRequest) {
  const user = await requireServerUser()
  const { searchParams } = new URL(req.url)
  const sourceId = searchParams.get('sourceId')

  if (!sourceId) return NextResponse.json({ error: 'sourceId required' }, { status: 400 })

  const db = getDb()
  const source = await db.selectOne<{ id: string; metadata: Record<string, unknown> }>(
    'document_sources',
    { where: { id: sourceId, org_id: user.orgId } },
  )
  if (!source) return NextResponse.json({ error: 'Source not found' }, { status: 404 })

  const { github: _removed, ...rest } = source.metadata || {}
  await db.update('document_sources', { id: sourceId }, {
    metadata: rest,
    updated_at: new Date().toISOString(),
  })

  return NextResponse.json({ ok: true })
}
