import type { Tool } from '@modelcontextprotocol/sdk/types.js'
import type { SdhClient, SourceInfo } from '../client.js'

export const listSourcesTool: Tool = {
  name: 'list_sources',
  description:
    'List all available documentation sources/collections. ' +
    'Shows the name, category, document count, and ID for each source. ' +
    'Use this to discover what documentation is available before searching, ' +
    'or to get source IDs for filtering search_docs results.',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
}

const CATEGORY_LABELS: Record<string, string> = {
  kb_article: 'KB Articles',
  product_docs: 'Product Documentation',
  sdk: 'SDK Reference',
  swagger: 'API Specification',
  best_practices: 'Best Practices',
}

export async function handleListSources(
  client: SdhClient,
): Promise<{ content: Array<{ type: 'text'; text: string }> }> {
  const { sources } = await client.listSources()

  if (sources.length === 0) {
    return {
      content: [{
        type: 'text',
        text: 'No documentation sources found. Documents need to be added before searching.',
      }],
    }
  }

  // Group by category for readability
  const grouped = new Map<string, SourceInfo[]>()
  for (const source of sources) {
    const list = grouped.get(source.category) || []
    list.push(source)
    grouped.set(source.category, list)
  }

  const lines: string[] = [`${sources.length} documentation source${sources.length !== 1 ? 's' : ''} available:`, '']

  for (const [category, categorySource] of grouped) {
    lines.push(`${CATEGORY_LABELS[category] || category}:`)
    for (const s of categorySource) {
      lines.push(`  • ${s.name}`)
      if (s.description) lines.push(`    ${s.description}`)
      lines.push(`    ${s.document_count} document${s.document_count !== 1 ? 's' : ''} | ID: ${s.id}`)
    }
    lines.push('')
  }

  return {
    content: [{ type: 'text', text: lines.join('\n').trimEnd() }],
  }
}
