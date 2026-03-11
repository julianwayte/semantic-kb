import { getDb } from './db'
import { embedText } from './embedding'
import type { DocCategory, SearchResult } from './types'

export interface SearchOptions {
  query: string
  orgId: string
  categories?: DocCategory[]
  sourceId?: string
  limit?: number
  threshold?: number
}

export interface SearchResults {
  results: SearchResult[]
  queryEmbedding: number[]
  latencyMs: number
}

export async function semanticSearch(opts: SearchOptions): Promise<SearchResults> {
  const { query, orgId, categories, sourceId, limit = 5, threshold = 0.72 } = opts

  const start = Date.now()
  const queryEmbedding = await embedText(query)
  const db = getDb()

  const rows = await db.matchChunks({
    queryEmbedding,
    matchThreshold: threshold,
    matchCount: Math.min(limit, 20),
    orgId,
    categories: categories?.length ? categories : null,
    sourceId: sourceId ?? null,
  })

  const results: SearchResult[] = rows.map(row => ({
    id: row.id,
    document_id: row.document_id,
    document_title: row.doc_title,
    category: row.category as DocCategory,
    section: (row.metadata?.section as string) || null,
    content: row.content,
    similarity: Math.round(row.similarity * 1000) / 1000,
    url: row.doc_url,
    metadata: row.metadata,
  }))

  return { results, queryEmbedding, latencyMs: Date.now() - start }
}

export async function logSearch(opts: {
  orgId: string
  query: string
  mode: 'search' | 'ask'
  resultsCount: number
  latencyMs: number
  apiKeyId?: string
}): Promise<string> {
  const db = getDb()
  const row = await db.insert<{ id: string }>('search_logs', {
    org_id: opts.orgId,
    query: opts.query,
    mode: opts.mode,
    results_count: opts.resultsCount,
    latency_ms: opts.latencyMs,
    api_key_id: opts.apiKeyId ?? null,
  })
  return row.id
}
