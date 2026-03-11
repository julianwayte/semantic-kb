import type { Tool } from '@modelcontextprotocol/sdk/types.js'
import type { SdhClient } from '../client.js'

export const getDocumentTool: Tool = {
  name: 'get_document',
  description:
    'Retrieve the full content of a specific document by its ID. ' +
    'Use this when search_docs returns a relevant result and you need to read the complete document, ' +
    'not just the matched excerpt.',
  inputSchema: {
    type: 'object',
    properties: {
      document_id: {
        type: 'string',
        description: 'The UUID of the document to retrieve (from search_docs results)',
      },
    },
    required: ['document_id'],
  },
}

export async function handleGetDocument(
  args: Record<string, unknown>,
  client: SdhClient,
): Promise<{ content: Array<{ type: 'text'; text: string }> }> {
  const documentId = args.document_id as string

  const doc = await client.getDocument(documentId)

  const lines: string[] = [
    `# ${doc.title}`,
    '',
    `Category: ${doc.category}`,
    doc.url ? `URL: ${doc.url}` : null,
    doc.word_count ? `Words: ${doc.word_count.toLocaleString()}` : null,
    `Status: ${doc.status}`,
    '',
    '---',
    '',
    doc.content_raw || '(No content available)',
  ].filter((l): l is string => l !== null)

  return {
    content: [{ type: 'text', text: lines.join('\n') }],
  }
}
