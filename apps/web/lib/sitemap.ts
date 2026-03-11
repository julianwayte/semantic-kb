/**
 * Sitemap parser — discovers URLs from sitemap.xml and sitemap index files.
 * Handles both standard sitemaps and sitemap index files (no external deps).
 */

export interface SitemapUrl {
  url: string
  lastmod?: string
  priority?: number
}

const UA = 'SemanticKB/1.0 (documentation indexer)'
const FETCH_TIMEOUT_MS = 15_000

/** Fetch and parse a sitemap URL, following sitemap-index one level deep. */
export async function fetchSitemapUrls(
  sitemapUrl: string,
  limit = 200,
): Promise<SitemapUrl[]> {
  const xml = await fetchText(sitemapUrl)

  // Sitemap index: contains <sitemapindex> with nested <sitemap> entries
  if (xml.includes('<sitemapindex')) {
    const childUrls = extractTagValues(xml, 'loc').slice(0, 10)  // fetch up to 10 sub-sitemaps
    const results: SitemapUrl[] = []
    for (const childUrl of childUrls) {
      try {
        const childXml = await fetchText(childUrl)
        results.push(...parseUrlset(childXml))
        if (results.length >= limit) break
      } catch (err) {
        console.warn(`[sitemap] Failed to fetch sub-sitemap ${childUrl}:`, err)
      }
    }
    return results.slice(0, limit)
  }

  // Standard sitemap: <urlset> with <url> entries
  return parseUrlset(xml).slice(0, limit)
}

/** Auto-discover sitemap URL for a domain if not explicitly given. */
export async function discoverSitemap(baseUrl: string): Promise<string | null> {
  const origin = new URL(baseUrl).origin

  // Common sitemap locations to try
  const candidates = [
    `${origin}/sitemap.xml`,
    `${origin}/sitemap_index.xml`,
    `${origin}/sitemap/sitemap.xml`,
  ]

  // Check robots.txt for Sitemap: directive first
  try {
    const robots = await fetchText(`${origin}/robots.txt`)
    const match = robots.match(/^Sitemap:\s*(.+)$/im)
    if (match) return match[1].trim()
  } catch {
    // ignore
  }

  for (const candidate of candidates) {
    try {
      const res = await fetch(candidate, {
        headers: { 'User-Agent': UA },
        signal: AbortSignal.timeout(5000),
      })
      if (res.ok) return candidate
    } catch {
      // try next
    }
  }

  return null
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function parseUrlset(xml: string): SitemapUrl[] {
  const urls: SitemapUrl[] = []
  // Match each <url>...</url> block
  const urlBlocks = xml.match(/<url>([\s\S]*?)<\/url>/g) || []

  for (const block of urlBlocks) {
    const loc = extractFirstTag(block, 'loc')
    if (!loc || !isValidUrl(loc)) continue

    const lastmod = extractFirstTag(block, 'lastmod') ?? undefined
    const priorityStr = extractFirstTag(block, 'priority')
    const priority = priorityStr ? parseFloat(priorityStr) : undefined

    urls.push({ url: loc, lastmod, priority })
  }

  return urls
}

function extractTagValues(xml: string, tag: string): string[] {
  const regex = new RegExp(`<${tag}>([^<]+)</${tag}>`, 'g')
  const results: string[] = []
  let match: RegExpExecArray | null
  while ((match = regex.exec(xml)) !== null) {
    const val = match[1].trim()
    if (val) results.push(val)
  }
  return results
}

function extractFirstTag(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<${tag}>([^<]+)</${tag}>`))
  return match ? match[1].trim() : null
}

function isValidUrl(str: string): boolean {
  try {
    new URL(str)
    return true
  } catch {
    return false
  }
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`)
  return res.text()
}
