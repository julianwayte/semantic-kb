/**
 * POST /api/webhooks/github
 *
 * Receives GitHub push webhook events and re-ingests changed documentation files.
 *
 * Setup per source:
 * 1. Go to your GitHub repo → Settings → Webhooks → Add webhook
 * 2. Payload URL: https://your-app.com/api/webhooks/github
 * 3. Content type: application/json
 * 4. Secret: the webhook_secret from your source's GitHub sync config
 * 5. Events: Just the push event
 *
 * GitHub Actions alternative (push-based ingestion without webhooks):
 * Add this to .github/workflows/sync-docs.yml in your repo:
 *
 *   name: Sync Docs to Semantic KB
 *   on:
 *     push:
 *       branches: [main]
 *       paths: ['docs/**']
 *   jobs:
 *     sync:
 *       runs-on: ubuntu-latest
 *       steps:
 *         - uses: actions/checkout@v4
 *           with: { fetch-depth: 2 }
 *         - name: Ingest changed files
 *           env:
 *             SDH_API_KEY: ${{ secrets.SDH_API_KEY }}
 *             SDH_SOURCE_ID: ${{ secrets.SDH_SOURCE_ID }}
 *             SDH_BASE_URL: ${{ secrets.SDH_BASE_URL }}
 *           run: |
 *             for file in $(git diff --name-only HEAD~1 HEAD -- docs/); do
 *               [[ "$file" == *.md || "$file" == *.yaml ]] || continue
 *               TITLE=$(head -1 "$file" | sed 's/^#\+ *//')
 *               CONTENT=$(cat "$file" | base64)
 *               EXT="${file##*.}"
 *               curl -sS -X POST "$SDH_BASE_URL/api/v1/ingest/document" \
 *                 -H "Authorization: Bearer $SDH_API_KEY" \
 *                 -H "Content-Type: application/json" \
 *                 -d "{\"title\":\"$TITLE\",\"content\":\"$CONTENT\",
 *                      \"category\":\"product_docs\",\"source_id\":\"$SDH_SOURCE_ID\",
 *                      \"url\":\"https://github.com/${{ github.repository }}/blob/main/$file\"}"
 *             done
 */
import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import {
  verifyWebhookSignature,
  refToBranch,
  changedFiles,
  getFileContent,
  detectFileType,
  globToRegex,
  type GitHubPushEvent,
  type GitHubSyncConfig,
} from '@/lib/github'
import { parseDocument } from '@/lib/parsers'
import { reingestDocument, createAndIngestDocument } from '@/lib/ingestion'
import type { DocCategory } from '@/lib/types'

export async function POST(req: NextRequest) {
  const event = req.headers.get('x-github-event')
  const rawBody = await req.text()
  const signature = req.headers.get('x-hub-signature-256') || ''

  // We only care about push events
  if (event !== 'push') {
    return NextResponse.json({ ok: true, skipped: true })
  }

  let payload: GitHubPushEvent
  try {
    payload = JSON.parse(rawBody) as GitHubPushEvent
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const repo = payload.repository?.full_name
  const branch = refToBranch(payload.ref)

  if (!repo) return NextResponse.json({ error: 'Missing repository' }, { status: 400 })

  const db = getDb()

  // Find all sources with this repo + branch configured (across all orgs)
  // We use raw SQL since we're querying inside JSONB
  const sources = await db.sql<{
    id: string
    org_id: string
    category: string
    metadata: Record<string, unknown>
  }>(
    `SELECT id, org_id, category, metadata
     FROM document_sources
     WHERE metadata->'github'->>'repo' = $1
       AND metadata->'github'->>'branch' = $2`,
    [repo, branch],
  )

  if (!sources.length) {
    return NextResponse.json({ ok: true, skipped: true, reason: 'no sources match this repo/branch' })
  }

  for (const source of sources) {
    const ghConfig = source.metadata.github as GitHubSyncConfig
    if (!ghConfig?.webhook_secret) continue

    // Verify webhook signature against this source's secret
    if (!verifyWebhookSignature(ghConfig.webhook_secret, rawBody, signature)) {
      console.warn(`[webhook/github] Signature mismatch for source ${source.id}`)
      continue
    }

    // Get the org's GitHub access token
    const org = await db.selectOne<{ settings: Record<string, unknown> }>(
      'organizations', { where: { id: source.org_id } }
    )
    const token = (org?.settings?.github as Record<string, unknown> | undefined)?.access_token as string | undefined
    if (!token) continue

    // Get changed files that match this source's path pattern
    const pattern = globToRegex(ghConfig.path_pattern)
    const affected = changedFiles(payload).filter(f => pattern.test(f))
    if (!affected.length) continue

    // Load existing documents for this source
    const existing = await db.select<{ id: string; url: string | null }>(
      'documents',
      { where: { source_id: source.id }, columns: 'id, url' },
    )
    const urlToDocId = new Map(existing.map(d => [d.url, d.id]))

    for (const filePath of affected) {
      const fileUrl = `https://github.com/${repo}/blob/${branch}/${filePath}`
      try {
        const content = await getFileContent(token, repo, filePath, branch)
        const fileType = detectFileType(filePath)
        const parsed = await parseDocument(content, fileType, fileUrl)

        const existingDocId = urlToDocId.get(fileUrl)
        if (existingDocId) {
          await reingestDocument({
            orgId: source.org_id,
            documentId: existingDocId,
            newContent: content,
            newTitle: parsed.title,
          })
        } else {
          await createAndIngestDocument({
            orgId: source.org_id,
            title: parsed.title,
            content,
            category: source.category as DocCategory,
            fileType,
            sourceId: source.id,
            url: fileUrl,
            metadata: { ...parsed.metadata, github_path: filePath },
          })
        }
      } catch (err) {
        console.error(`[webhook/github] Failed to process ${filePath}:`, err)
      }
    }
  }

  return NextResponse.json({ ok: true })
}
