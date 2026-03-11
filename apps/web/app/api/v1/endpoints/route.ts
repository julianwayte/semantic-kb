/**
 * POST /api/v1/endpoints
 *
 * Semantic search restricted to Swagger/OpenAPI docs.
 * Returns structured endpoint results with method, path, tags, and summary
 * extracted from chunk metadata — purpose-built for "find API endpoint" UX.
 *
 * Request body:
 *   { query: string, source_id?: string, limit?: number, threshold?: number }
 *
 * Response:
 *   { results: EndpointResult[], query_id: string }
 */
import { NextRequest, NextResponse } from 'next/server'
import { validateApiKey, hasScope } from '@/lib/api-keys'
import { semanticSearch, logSearch } from '@/lib/search'
import { withCors, corsOptions } from '@/lib/cors'

export interface EndpointResult {
  chunk_id: string
  document_id: string
  document_title: string
  method: string | null
  path: string | null
  summary: string | null
  tags: string[]
  operation_id: string | null
  deprecated: boolean
  similarity: number
  content: string
  url: string | null
}

export function OPTIONS() { return corsOptions() }

export async function POST(req: NextRequest) {
  const auth = await validateApiKey(req.headers.get('authorization'))
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasScope(auth.scopes, 'search')) {
    return NextResponse.json({ error: 'Insufficient scope' }, { status: 403 })
  }

  let body: { query?: string; source_id?: string; limit?: number; threshold?: number }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!body.query?.trim()) {
    return NextResponse.json({ error: 'query is required' }, { status: 400 })
  }

  try {
    const { results, latencyMs } = await semanticSearch({
      query: body.query,
      orgId: auth.orgId,
      categories: ['swagger'],
      sourceId: body.source_id,
      limit: body.limit ?? 10,
      threshold: body.threshold ?? 0.5,
    })

    const queryId = await logSearch({
      orgId: auth.orgId,
      query: body.query,
      mode: 'search',
      resultsCount: results.length,
      latencyMs,
      apiKeyId: auth.keyId,
    })

    // Reshape results to include structured endpoint info from metadata
    const endpointResults: EndpointResult[] = results.map(r => {
      const meta = r.metadata as {
        method?: string
        path?: string
        tags?: string[]
        operation_id?: string
        deprecated?: boolean
        section?: string
      }

      // Extract summary from chunk content ("Summary: ..." line)
      const summaryMatch = r.content.match(/^Summary: (.+)$/m)
      const summary = summaryMatch?.[1]?.trim() ?? null

      return {
        chunk_id: r.id,
        document_id: r.document_id,
        document_title: r.doc_title,
        method: meta.method ?? extractMethodFromSection(meta.section),
        path: meta.path ?? extractPathFromSection(meta.section),
        summary,
        tags: meta.tags ?? [],
        operation_id: meta.operation_id ?? null,
        deprecated: meta.deprecated ?? false,
        similarity: r.similarity,
        content: r.content,
        url: r.doc_url,
      }
    })

    return withCors(NextResponse.json({ results: endpointResults, query_id: queryId }))
  } catch (err) {
    console.error('[v1/endpoints]', err)
    return withCors(NextResponse.json({ error: 'Search failed' }, { status: 500 }))
  }
}

function extractMethodFromSection(section?: string): string | null {
  if (!section) return null
  const match = section.match(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)/)
  return match?.[1] ?? null
}

function extractPathFromSection(section?: string): string | null {
  if (!section) return null
  const match = section.match(/^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) (\/.+)/)
  return match?.[1] ?? null
}
