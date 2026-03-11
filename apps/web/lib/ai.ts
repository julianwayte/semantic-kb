import Anthropic from '@anthropic-ai/sdk'
import type { SearchResult, AskResponse, Citation } from './types'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const MODEL = 'claude-sonnet-4-6'
const MAX_CONTEXT_CHUNKS = 8

export interface AskOptions {
  question: string
  chunks: SearchResult[]
  companyName?: string
  context?: Record<string, unknown>
}

/**
 * Synthesize an AI answer from retrieved document chunks using Claude.
 * Returns a structured AskResponse.
 */
export async function synthesizeAnswer(opts: AskOptions): Promise<AskResponse> {
  const { question, chunks, companyName = 'the product', context } = opts

  // Take up to MAX_CONTEXT_CHUNKS
  const selectedChunks = chunks.slice(0, MAX_CONTEXT_CHUNKS)

  if (selectedChunks.length === 0) {
    return {
      answer: 'I could not find relevant documentation to answer this question.',
      steps: [],
      code_example: null,
      confidence: 'low',
      citations: [],
      related_topics: [],
      query_id: '',
    }
  }

  const systemPrompt = `You are a technical support AI for ${companyName}. Your knowledge comes exclusively from the provided documentation excerpts. Answer the user's question thoroughly and accurately. If the documentation does not contain enough information to fully answer the question, say so clearly — do not fabricate information.

You MUST respond with a valid JSON object in exactly this structure:
{
  "answer": "Direct answer in 1-3 sentences",
  "steps": ["Step 1", "Step 2"],
  "code_example": "code string or null",
  "confidence": "high" | "medium" | "low",
  "citations": [
    {
      "source_num": 1,
      "document_title": "Title",
      "section": "Section name or null",
      "document_id": "uuid",
      "url": "url or null"
    }
  ],
  "related_topics": ["topic1", "topic2"]
}

Rules:
- "steps" should be empty array [] if the answer doesn't require steps
- "code_example" is null if no code is relevant
- "confidence" is "high" if documentation directly answers the question, "medium" if partially, "low" if documentation is sparse
- "citations" must reference only the sources provided below using [Source N] numbering
- "related_topics" should suggest 2-3 topics the user might also want to explore`

  const excerpts = selectedChunks
    .map((c, i) =>
      `[Source ${i + 1}] ${c.document_title}${c.section ? ` — ${c.section}` : ''}\n${c.content}`,
    )
    .join('\n\n---\n\n')

  const userMessage = `User question: ${question}${
    context ? `\nContext: ${JSON.stringify(context)}` : ''
  }

Documentation excerpts:
${excerpts}

Respond with only the JSON object, no additional text.`

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 2048,
    messages: [{ role: 'user', content: userMessage }],
    system: systemPrompt,
  })

  const rawText = response.content[0].type === 'text' ? response.content[0].text : ''

  let parsed: AskResponse
  try {
    // Strip any markdown code fences if model wraps it
    const json = rawText.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '')
    parsed = JSON.parse(json)

    // Inject real document_id and url into citations
    parsed.citations = parsed.citations.map((c: Citation) => {
      const source = selectedChunks[c.source_num - 1]
      return {
        ...c,
        document_id: source?.document_id || '',
        url: source?.url || null,
        document_title: source?.document_title || c.document_title,
        section: source?.section || c.section,
      }
    })
  } catch {
    // Fallback if model didn't return valid JSON
    parsed = {
      answer: rawText,
      steps: [],
      code_example: null,
      confidence: 'medium',
      citations: selectedChunks.map((c, i) => ({
        source_num: i + 1,
        document_title: c.document_title,
        section: c.section,
        document_id: c.document_id,
        url: c.url,
      })),
      related_topics: [],
      query_id: '',
    }
  }

  return parsed
}
