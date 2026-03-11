/**
 * POST /api/internal/github/sync
 * Manually trigger a full sync of a GitHub-connected source.
 *
 * Fetches all files matching the configured path pattern, then:
 * - Creates new documents for files not yet indexed
 * - Re-ingests existing documents whose GitHub path matches (by URL field)
 *
 * Body: { sourceId }
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { listRepoFiles, getFileContent, detectFileType, type GitHubSyncConfig } from '@/lib/github'
import { createAndIngestDocument, reingestDocument } from '@/lib/ingestion'
import { parseDocument } from '@/lib/parsers'
import type { DocCategory } from '@/lib/types'

export async function POST(req: NextRequest) {
  const user = await requireServerUser()
  const { sourceId } = await req.json()

  if (!sourceId) return NextResponse.json({ error: 'sourceId required' }, { status: 400 })

  const db = getDb()

  // Load source + org GitHub token
  const [source, org] = await Promise.all([
    db.selectOne<{
      id: string; name: string; category: string; metadata: Record<string, unknown>
    }>('document_sources', { where: { id: sourceId, org_id: user.orgId } }),
    db.selectOne<{ settings: Record<string, unknown> }>(
      'organizations', { where: { id: user.orgId } }
    ),
  ])

  if (!source) return NextResponse.json({ error: 'Source not found' }, { status: 404 })

  const ghConfig = source.metadata?.github as GitHubSyncConfig | undefined
  if (!ghConfig?.repo) {
    return NextResponse.json({ error: 'Source has no GitHub sync configured' }, { status: 400 })
  }

  const token = (org?.settings?.github as Record<string, unknown> | undefined)?.access_token as string | undefined
  if (!token) {
    return NextResponse.json({ error: 'GitHub not connected — go to Settings to connect' }, { status: 400 })
  }

  try {
    const files = await listRepoFiles(token, ghConfig.repo, ghConfig.branch, ghConfig.path_pattern)

    if (!files.length) {
      return NextResponse.json({ ok: true, synced: 0, message: 'No files matched the pattern' })
    }

    // Load existing documents for this source to detect re-ingestion vs create
    const existing = await db.select<{ id: string; url: string | null }>(
      'documents',
      { where: { source_id: sourceId }, columns: 'id, url' },
    )
    const urlToDocId = new Map(existing.map(d => [d.url, d.id]))

    const results = { created: 0, updated: 0, errors: 0 }

    for (const file of files) {
      const fileUrl = `https://github.com/${ghConfig.repo}/blob/${ghConfig.branch}/${file.path}`
      try {
        const content = await getFileContent(token, ghConfig.repo, file.path, ghConfig.branch)
        const fileType = detectFileType(file.path)
        const parsed = await parseDocument(content, fileType, fileUrl)

        const existingDocId = urlToDocId.get(fileUrl)
        if (existingDocId) {
          await reingestDocument({
            orgId: user.orgId,
            documentId: existingDocId,
            newContent: content,
            newTitle: parsed.title,
          })
          results.updated++
        } else {
          await createAndIngestDocument({
            orgId: user.orgId,
            title: parsed.title,
            content,
            category: source.category as DocCategory,
            fileType,
            sourceId,
            url: fileUrl,
            metadata: { ...parsed.metadata, github_path: file.path, github_sha: file.sha },
          })
          results.created++
        }
      } catch (err) {
        console.error(`[github/sync] Error processing ${file.path}:`, err)
        results.errors++
      }
    }

    // Update last_synced_at on source
    await db.update('document_sources', { id: sourceId }, {
      metadata: {
        ...source.metadata,
        github: { ...ghConfig, last_synced_at: new Date().toISOString() },
      },
      updated_at: new Date().toISOString(),
    })

    return NextResponse.json({ ok: true, ...results, total_files: files.length })
  } catch (err) {
    console.error('[github/sync]', err)
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}
