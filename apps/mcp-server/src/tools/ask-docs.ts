import type { Tool } from '@modelcontextprotocol/sdk/types.js'
import type { SdhClient, AskResponse } from '../client.js'

export const askDocsTool: Tool = {
  name: 'ask_docs',
  description:
    'Ask a natural language question and receive a structured AI-synthesized answer ' +
    'grounded in the company\'s documentation. ' +
    'Returns a direct answer, step-by-step instructions, code examples, and citations. ' +
    'Use this for complex questions that need synthesis across multiple doc sources.',
  inputSchema: {
    type: 'object',
    properties: {
      question: {
        type: 'string',
        description: 'The question to answer from the documentation',
      },
      categories: {
        type: 'array',
        items: {
          type: 'string',
          enum: ['kb_article', 'product_docs', 'sdk', 'swagger', 'best_practices'],
        },
        description: 'Limit the search to specific doc categories (optional)',
      },
      context: {
        type: 'object',
        description: 'Optional additional context (e.g. product version, user plan)',
        additionalProperties: true,
      },
    },
    required: ['question'],
  },
}

export async function handleAskDocs(
  args: Record<string, unknown>,
  client: SdhClient,
): Promise<{ content: Array<{ type: 'text'; text: string }> }> {
  const question = args.question as string
  const categories = args.categories as string[] | undefined
  const context = args.context as Record<string, unknown> | undefined

  const answer: AskResponse = await client.ask({ question, categories, context })

  const lines: string[] = []

  // Confidence indicator
  const confidenceIcon = { high: '✓', medium: '~', low: '?' }[answer.confidence]
  lines.push(`[${confidenceIcon} ${answer.confidence} confidence]`)
  lines.push('')

  // Direct answer
  lines.push(answer.answer)

  // Steps
  if (answer.steps.length > 0) {
    lines.push('')
    lines.push('Steps:')
    answer.steps.forEach((step, i) => {
      lines.push(`  ${i + 1}. ${step}`)
    })
  }

  // Code example
  if (answer.code_example) {
    lines.push('')
    lines.push('Example:')
    lines.push('```')
    lines.push(answer.code_example)
    lines.push('```')
  }

  // Related topics
  if (answer.related_topics.length > 0) {
    lines.push('')
    lines.push(`Related: ${answer.related_topics.join(', ')}`)
  }

  // Citations
  if (answer.citations.length > 0) {
    lines.push('')
    lines.push('Sources:')
    answer.citations.forEach(c => {
      const loc = c.section ? `${c.document_title} › ${c.section}` : c.document_title
      const link = c.url ? ` (${c.url})` : ''
      lines.push(`  [${c.source_num}] ${loc}${link}`)
    })
  }

  return {
    content: [{ type: 'text', text: lines.join('\n') }],
  }
}
