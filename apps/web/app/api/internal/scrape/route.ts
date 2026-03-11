/**
 * POST /api/internal/scrape
 *
 * Scrape and ingest a single URL or all URLs from a sitemap.
 *
 * Single URL:   { url, sourceId, category }
 * Sitemap:      { sitemap_url, sourceId, category, limit? }
 * Auto-detect:  { url, sourceId, category, discover_sitemap: true }
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { parseDocument } from '@/lib/parsers'
import { createAndIngestDocument } from '@/lib/ingestion'
import { fetchSitemapUrls, discoverSitemap } from '@/lib/sitemap'
import type { DocCategory } from '@/lib/types'

const UA = 'SemanticKB/1.0 (documentation indexer)'
const FETCH_TIMEOUT_MS = 15_000
const DEFAULT_SITEMAP_LIMIT = 50

export async function POST(req: NextRequest) {
  const user = await requireServerUser()
  const body = await req.json()
  const { url, sitemap_url, sourceId, category, discover_sitemap, limit } = body

  if (!category) {
    return NextResponse.json({ error: 'category is required' }, { status: 400 })
  }
  if (!url && !sitemap_url) {
    return NextResponse.json({ error: 'url or sitemap_url is required' }, { status: 400 })
  }

  // ─── Sitemap mode ──────────────────────────────────────────────────────────
  if (sitemap_url || discover_sitemap) {
    const targetSitemap = sitemap_url || (discover_sitemap ? await discoverSitemap(url) : null)

    if (!targetSitemap) {
      return NextResponse.json(
        { error: 'Could not discover a sitemap for this URL. Provide sitemap_url explicitly.' },
        { status: 422 },
      )
    }

    try {
      const sitemapUrls = await fetchSitemapUrls(targetSitemap, limit ?? DEFAULT_SITEMAP_LIMIT)

      if (!sitemapUrls.length) {
        return NextResponse.json({ error: 'Sitemap contained no URLs' }, { status: 422 })
      }

      // Fire all ingestions — they run async in the pipeline
      const jobs: Array<{ url: string; document_id: string; job_id: string }> = []
      const errors: Array<{ url: string; error: string }> = []

      for (const { url: pageUrl } of sitemapUrls) {
        try {
          const result = await scrapeSingleUrl(pageUrl, {
            orgId: user.orgId,
            sourceId,
            category: category as DocCategory,
          })
          jobs.push({ url: pageUrl, ...result })
        } catch (err) {
          errors.push({ url: pageUrl, error: (err as Error).message })
        }
      }

      return NextResponse.json(
        {
          mode: 'sitemap',
          sitemap_url: targetSitemap,
          queued: jobs.length,
          errors: errors.length,
          jobs,
          ...(errors.length ? { error_details: errors } : {}),
        },
        { status: 202 },
      )
    } catch (err) {
      return NextResponse.json({ error: (err as Error).message }, { status: 500 })
    }
  }

  // ─── Single URL mode ───────────────────────────────────────────────────────
  try {
    const result = await scrapeSingleUrl(url, {
      orgId: user.orgId,
      sourceId,
      category: category as DocCategory,
    })
    return NextResponse.json(
      { document_id: result.document_id, job_id: result.job_id },
      { status: 202 },
    )
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 })
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function scrapeSingleUrl(
  url: string,
  opts: { orgId: string; sourceId?: string; category: DocCategory },
): Promise<{ document_id: string; job_id: string }> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`)

  const contentType = res.headers.get('content-type') || ''
  const rawContent = await res.text()

  let fileType = 'txt'
  if (contentType.includes('html')) fileType = 'html'
  else if (contentType.includes('yaml') || url.endsWith('.yaml') || url.endsWith('.yml')) fileType = 'yaml'
  else if (contentType.includes('json') || url.endsWith('.json')) fileType = 'json'
  else if (url.endsWith('.md')) fileType = 'md'

  const parsed = await parseDocument(rawContent, fileType, url)

  const result = await createAndIngestDocument({
    orgId: opts.orgId,
    title: parsed.title,
    content: rawContent,
    category: opts.category,
    fileType,
    sourceId: opts.sourceId,
    url,
    metadata: parsed.metadata,
  })

  return { document_id: result.documentId, job_id: result.jobId }
}
