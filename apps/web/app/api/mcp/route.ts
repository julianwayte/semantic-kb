/**
 * Hosted MCP endpoint — stateless HTTP transport.
 *
 * Implements the MCP JSON-RPC protocol over a single POST endpoint.
 * This is compatible with all serverless hosts (Vercel, Cloudflare Workers, etc.)
 * since there is no long-lived SSE connection required.
 *
 * Authentication: Bearer <sdh_api_key> in Authorization header.
 *
 * For full SSE transport (needed by some MCP hosts), run the standalone
 * @semantic-kb/mcp-server package with the --http flag on a long-lived server.
 */

import { NextRequest, NextResponse } from 'next/server'
import { validateApiKey, hasScope } from '@/lib/api-keys'
import { semanticSearch, logSearch } from '@/lib/search'
import { synthesizeAnswer } from '@/lib/ai'
import { createServiceClient } from '@/lib/supabase/server'

// ─── MCP protocol types ───────────────────────────────────────────────────────

interface JsonRpcRequest {
  jsonrpc: '2.0'
  id: string | number | null
  method: string
  params?: unknown
}

interface JsonRpcResponse {
  jsonrpc: '2.0'
  id: string | number | null
  result?: unknown
  error?: { code: number; message: string; data?: unknown }
}

function ok(id: string | number | null, result: unknown): NextResponse {
  const body: JsonRpcResponse = { jsonrpc: '2.0', id, result }
  return NextResponse.json(body)
}

function err(id: string | number | null, code: number, message: string, data?: unknown): NextResponse {
  const body: JsonRpcResponse = { jsonrpc: '2.0', id, error: { code, message, data } }
  return NextResponse.json(body, { status: 200 }) // MCP errors are always HTTP 200
}

// MCP error codes
const PARSE_ERROR      = -32700
const INVALID_REQUEST  = -32600
const METHOD_NOT_FOUND = -32601
const INVALID_PARAMS   = -32602
const INTERNAL_ERROR   = -32603

// ─── Tool definitions ─────────────────────────────────────────────────────────

const TOOLS = [
  {
    name: 'search_docs',
    description:
      'Semantically search across the company\'s technical documentation. ' +
      'Returns the most relevant document chunks ranked by similarity.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Natural language search query' },
        categories: {
          type: 'array',
          items: { type: 'string', enum: ['kb_article', 'product_docs', 'sdk', 'swagger', 'best_practices'] },
          description: 'Filter to specific doc categories (optional)',
        },
        limit: { type: 'integer', description: 'Number of results (default: 5, max: 20)', default: 5 },
        source_id: { type: 'string', description: 'Filter to a specific source ID (optional)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'ask_docs',
    description:
      'Ask a natural language question and receive a structured AI-synthesized answer ' +
      'grounded in the company\'s documentation. Returns answer, steps, code examples, citations.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'The question to answer from documentation' },
        categories: {
          type: 'array',
          items: { type: 'string', enum: ['kb_article', 'product_docs', 'sdk', 'swagger', 'best_practices'] },
        },
        context: { type: 'object', description: 'Optional additional context', additionalProperties: true },
      },
      required: ['question'],
    },
  },
  {
    name: 'list_sources',
    description: 'List all available documentation sources. Returns name, category, document count, and ID.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'get_document',
    description: 'Retrieve the full content of a document by its ID (obtained from search_docs results).',
    inputSchema: {
      type: 'object',
      properties: {
        document_id: { type: 'string', description: 'UUID of the document to retrieve' },
      },
      required: ['document_id'],
    },
  },
]

// ─── Request handler ──────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  // Auth
  const auth = await validateApiKey(req.headers.get('authorization'))
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!hasScope(auth.scopes, 'search')) {
    return NextResponse.json({ error: 'Insufficient scope — requires search scope' }, { status: 403 })
  }

  // Parse JSON-RPC body
  let rpc: JsonRpcRequest
  try {
    rpc = await req.json()
  } catch {
    return NextResponse.json(
      { jsonrpc: '2.0', id: null, error: { code: PARSE_ERROR, message: 'Parse error' } },
      { status: 200 },
    )
  }

  if (rpc.jsonrpc !== '2.0' || !rpc.method) {
    return err(rpc.id ?? null, INVALID_REQUEST, 'Invalid JSON-RPC request')
  }

  const id = rpc.id ?? null

  try {
    return await routeMethod(rpc.method, rpc.params, id, auth.orgId)
  } catch (e) {
    console.error('[mcp]', e)
    return err(id, INTERNAL_ERROR, e instanceof Error ? e.message : 'Internal error')
  }
}

// Also support GET for capability discovery
export async function GET() {
  return NextResponse.json({
    name: 'semantic-kb',
    version: '1.0.0',
    description: 'Semantic search and AI Q&A over your company\'s documentation',
    transport: 'http-stateless',
    endpoint: 'POST /api/mcp',
    authentication: 'Bearer <sdh_api_key>',
  })
}

// ─── Method router ────────────────────────────────────────────────────────────

async function routeMethod(
  method: string,
  params: unknown,
  id: string | number | null,
  orgId: string,
): Promise<NextResponse> {
  switch (method) {
    // ── MCP lifecycle ──────────────────────────────────────────────────────
    case 'initialize':
      return ok(id, {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'semantic-kb', version: '1.0.0' },
      })

    case 'notifications/initialized':
      return ok(id, null)

    case 'ping':
      return ok(id, {})

    // ── Tool discovery ─────────────────────────────────────────────────────
    case 'tools/list':
      return ok(id, { tools: TOOLS })

    // ── Tool execution ─────────────────────────────────────────────────────
    case 'tools/call': {
      const p = params as { name?: string; arguments?: Record<string, unknown> }
      if (!p?.name) return err(id, INVALID_PARAMS, 'tools/call requires "name"')
      return handleToolCall(p.name, p.arguments ?? {}, id, orgId)
    }

    // ── Resources (not implemented) ────────────────────────────────────────
    case 'resources/list':
      return ok(id, { resources: [] })

    case 'prompts/list':
      return ok(id, { prompts: [] })

    default:
      return err(id, METHOD_NOT_FOUND, `Method not found: ${method}`)
  }
}

// ─── Tool call handlers ───────────────────────────────────────────────────────

async function handleToolCall(
  name: string,
  args: Record<string, unknown>,
  id: string | number | null,
  orgId: string,
): Promise<NextResponse> {
  switch (name) {
    case 'search_docs':   return toolSearchDocs(args, id, orgId)
    case 'ask_docs':      return toolAskDocs(args, id, orgId)
    case 'list_sources':  return toolListSources(id, orgId)
    case 'get_document':  return toolGetDocument(args, id, orgId)
    default:
      return err(id, METHOD_NOT_FOUND, `Unknown tool: ${name}`)
  }
}

async function toolSearchDocs(
  args: Record<string, unknown>,
  id: string | number | null,
  orgId: string,
): Promise<NextResponse> {
  if (!args.query) return err(id, INVALID_PARAMS, '"query" is required')

  const start = Date.now()
  const { results, latencyMs } = await semanticSearch({
    query: args.query as string,
    orgId,
    categories: args.categories as string[] | undefined,
    sourceId: args.source_id as string | undefined,
    limit: (args.limit as number | undefined) ?? 5,
  })

  await logSearch({ orgId, query: args.query as string, mode: 'search', resultsCount: results.length, latencyMs })

  const text = results.length === 0
    ? `No results found for: "${args.query}"`
    : results.map((r, i) =>
        [
          `[${i + 1}] ${r.document_title}${r.section ? ` › ${r.section}` : ''} (${(r.similarity * 100).toFixed(0)}% match)`,
          r.url ? `Source: ${r.url}` : null,
          '',
          r.content,
        ].filter(Boolean).join('\n'),
      ).join('\n\n---\n\n')

  return ok(id, { content: [{ type: 'text', text }] })
}

async function toolAskDocs(
  args: Record<string, unknown>,
  id: string | number | null,
  orgId: string,
): Promise<NextResponse> {
  if (!args.question) return err(id, INVALID_PARAMS, '"question" is required')

  const start = Date.now()

  const { results } = await semanticSearch({
    query: args.question as string,
    orgId,
    categories: args.categories as string[] | undefined,
    limit: 8,
    threshold: 0.65,
  })

  const svc = createServiceClient()
  const { data: org } = await svc.from('organizations').select('name').eq('id', orgId).single()

  const answer = await synthesizeAnswer({
    question: args.question as string,
    chunks: results,
    companyName: org?.name,
    context: args.context as Record<string, unknown> | undefined,
  })

  const latencyMs = Date.now() - start
  await logSearch({ orgId, query: args.question as string, mode: 'ask', resultsCount: results.length, latencyMs })

  const lines = [
    `[${answer.confidence} confidence] ${answer.answer}`,
  ]
  if (answer.steps.length > 0) {
    lines.push('', 'Steps:')
    answer.steps.forEach((s, i) => lines.push(`  ${i + 1}. ${s}`))
  }
  if (answer.code_example) {
    lines.push('', '```', answer.code_example, '```')
  }
  if (answer.citations.length > 0) {
    lines.push('', 'Sources:')
    answer.citations.forEach(c => {
      lines.push(`  [${c.source_num}] ${c.document_title}${c.section ? ` › ${c.section}` : ''}${c.url ? ` (${c.url})` : ''}`)
    })
  }
  if (answer.related_topics.length > 0) {
    lines.push('', `Related: ${answer.related_topics.join(', ')}`)
  }

  return ok(id, { content: [{ type: 'text', text: lines.join('\n') }] })
}

async function toolListSources(
  id: string | number | null,
  orgId: string,
): Promise<NextResponse> {
  const svc = createServiceClient()
  const { data: sources } = await svc
    .from('document_sources')
    .select('*, documents(count)')
    .eq('org_id', orgId)
    .order('category')

  const LABELS: Record<string, string> = {
    kb_article: 'KB Articles', product_docs: 'Product Docs',
    sdk: 'SDK', swagger: 'API Spec', best_practices: 'Best Practices',
  }

  if (!sources?.length) {
    return ok(id, { content: [{ type: 'text', text: 'No documentation sources found.' }] })
  }

  const lines = sources.map((s: Record<string, unknown>) => {
    const count = Array.isArray(s.documents) ? ((s.documents[0] as { count: number })?.count ?? 0) : 0
    return `• ${s.name as string} [${LABELS[s.category as string] || s.category}] — ${count} docs | ID: ${s.id as string}`
  })

  return ok(id, { content: [{ type: 'text', text: lines.join('\n') }] })
}

async function toolGetDocument(
  args: Record<string, unknown>,
  id: string | number | null,
  orgId: string,
): Promise<NextResponse> {
  if (!args.document_id) return err(id, INVALID_PARAMS, '"document_id" is required')

  const svc = createServiceClient()
  const { data, error } = await svc
    .from('documents')
    .select('id, title, category, url, content_raw, word_count, status, created_at, updated_at')
    .eq('id', args.document_id as string)
    .eq('org_id', orgId)
    .single()

  if (error || !data) {
    return ok(id, {
      content: [{ type: 'text', text: `Document not found: ${args.document_id}` }],
      isError: true,
    })
  }

  const lines = [
    `# ${data.title}`,
    '',
    `Category: ${data.category}`,
    data.url ? `URL: ${data.url}` : null,
    data.word_count ? `Words: ${data.word_count.toLocaleString()}` : null,
    '',
    '---',
    '',
    data.content_raw || '(No content available)',
  ].filter((l): l is string => l !== null)

  return ok(id, { content: [{ type: 'text', text: lines.join('\n') }] })
}
