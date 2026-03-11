import type { Tool } from '@modelcontextprotocol/sdk/types.js'
import type { SdhClient, SearchResult } from '../client.js'

export const searchDocsTool: Tool = {
  name: 'search_docs',
  description:
    'Semantically search across the company\'s technical documentation. ' +
    'Returns the most relevant document chunks ranked by similarity. ' +
    'Use this when you need to find specific information or check what documentation exists on a topic.',
  inputSchema: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Natural language search query',
      },
      categories: {
        type: 'array',
        items: {
          type: 'string',
          enum: ['kb_article', 'product_docs', 'sdk', 'swagger', 'best_practices'],
        },
        description: 'Filter results to specific documentation categories (optional). Omit to search all categories.',
      },
      limit: {
        type: 'integer',
        description: 'Maximum number of results to return (default: 5, max: 20)',
        default: 5,
        minimum: 1,
        maximum: 20,
      },
      source_id: {
        type: 'string',
        description: 'Filter to a specific documentation source by ID (optional)',
      },
    },
    required: ['query'],
  },
}

export async function handleSearchDocs(
  args: Record<string, unknown>,
  client: SdhClient,
): Promise<{ content: Array<{ type: 'text'; text: string }> }> {
  const query = args.query as string
  const categories = args.categories as string[] | undefined
  const limit = (args.limit as number | undefined) ?? 5
  const source_id = args.source_id as string | undefined

  const { results } = await client.search({ query, categories, limit, source_id })

  if (results.length === 0) {
    return {
      content: [{
        type: 'text',
        text: `No documentation found matching: "${query}"\n\nTry broadening your search query or removing category filters.`,
      }],
    }
  }

  const formatted = results.map((r: SearchResult, i: number) => {
    const lines = [
      `[Result ${i + 1}] ${r.document_title}${r.section ? ` › ${r.section}` : ''}`,
      `Category: ${r.category} | Similarity: ${(r.similarity * 100).toFixed(0)}%`,
      r.url ? `Source: ${r.url}` : null,
      '',
      r.content,
    ].filter(Boolean)
    return lines.join('\n')
  })

  return {
    content: [{
      type: 'text',
      text: `Found ${results.length} result${results.length !== 1 ? 's' : ''} for "${query}":\n\n${formatted.join('\n\n---\n\n')}`,
    }],
  }
}
