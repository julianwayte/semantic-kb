import type { DocCategory } from './types'
import { estimateTokens } from './utils'

export interface Chunk {
  content: string
  chunk_index: number
  token_count: number
  metadata: {
    section?: string
    category: DocCategory
    // Swagger-specific fields (populated for swagger chunks)
    method?: string
    path?: string
    tags?: string[]
    operation_id?: string
    deprecated?: boolean
  }
}

const TARGET_TOKENS = 512
const OVERLAP_TOKENS = 64
const CHARS_PER_TOKEN = 4

const TARGET_CHARS = TARGET_TOKENS * CHARS_PER_TOKEN
const OVERLAP_CHARS = OVERLAP_TOKENS * CHARS_PER_TOKEN

/**
 * Split document text into chunks based on category-specific strategy.
 */
export function chunkDocument(
  text: string,
  category: DocCategory,
  documentTitle: string,
): Chunk[] {
  switch (category) {
    case 'swagger':
      return chunkSwagger(text, category)
    case 'sdk':
      return chunkSdk(text, category)
    default:
      return chunkNarrative(text, category)
  }
}

// ─── Narrative splitting (KB, product docs, best practices) ──────────────────

function chunkNarrative(text: string, category: DocCategory): Chunk[] {
  // Split on H2/H3 headers first
  const sections = splitOnHeaders(text)
  const chunks: Chunk[] = []

  for (const section of sections) {
    const sectionChunks = splitOnSize(section.content, TARGET_CHARS, OVERLAP_CHARS)
    for (const raw of sectionChunks) {
      const content = raw.trim()
      if (!content) continue
      chunks.push({
        content,
        chunk_index: chunks.length,
        token_count: estimateTokens(content),
        metadata: { section: section.heading || undefined, category },
      })
    }
  }

  return chunks
}

// ─── SDK splitting (preserve code blocks) ────────────────────────────────────

function chunkSdk(text: string, category: DocCategory): Chunk[] {
  // Split at function/class boundaries: look for patterns like "### functionName"
  // or triple-backtick code blocks
  const MAX_CHARS = 600 * CHARS_PER_TOKEN
  const segments = splitOnCodeBoundaries(text)
  const chunks: Chunk[] = []

  for (const seg of segments) {
    if (seg.length <= MAX_CHARS) {
      const content = seg.trim()
      if (content) {
        chunks.push({
          content,
          chunk_index: chunks.length,
          token_count: estimateTokens(content),
          metadata: { category },
        })
      }
    } else {
      // Too large — split further
      const sub = splitOnSize(seg, TARGET_CHARS, OVERLAP_CHARS)
      for (const raw of sub) {
        const content = raw.trim()
        if (content) {
          chunks.push({
            content,
            chunk_index: chunks.length,
            token_count: estimateTokens(content),
            metadata: { category },
          })
        }
      }
    }
  }

  return chunks
}

// ─── Swagger splitting (one chunk per endpoint section) ──────────────────────

const HTTP_METHODS = 'GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS'
const ENDPOINT_HEADER = new RegExp(`^## (${HTTP_METHODS}) (/.*)`, 'm')
const ENDPOINT_SPLIT = new RegExp(`(?=^## (?:${HTTP_METHODS}) /)`, 'm')

function chunkSwagger(text: string, category: DocCategory): Chunk[] {
  const parts = text.split(ENDPOINT_SPLIT)
  const chunks: Chunk[] = []

  for (const part of parts) {
    const content = part.trim()
    if (!content) continue

    const match = content.match(ENDPOINT_HEADER)

    let method: string | undefined
    let path: string | undefined
    let section: string

    if (match) {
      method = match[1]
      path = match[2].split('\n')[0].trim()
      section = `${method} ${path}`
    } else {
      section = 'Overview'
    }

    // Extract tags from content ("Tags: users, management")
    const tagsMatch = content.match(/^Tags: (.+)$/m)
    const tags = tagsMatch ? tagsMatch[1].split(',').map(t => t.trim()) : undefined

    // Extract operationId from content ("Operation ID: getUserById")
    const opIdMatch = content.match(/^Operation ID: (.+)$/m)
    const operation_id = opIdMatch ? opIdMatch[1].trim() : undefined

    const deprecated = /^⚠️ Deprecated/m.test(content)

    chunks.push({
      content,
      chunk_index: chunks.length,
      token_count: estimateTokens(content),
      metadata: {
        section,
        category,
        ...(method && { method }),
        ...(path && { path }),
        ...(tags && { tags }),
        ...(operation_id && { operation_id }),
        ...(deprecated && { deprecated }),
      },
    })
  }

  return chunks
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

interface Section {
  heading: string | null
  content: string
}

function splitOnHeaders(text: string): Section[] {
  const lines = text.split('\n')
  const sections: Section[] = []
  let currentHeading: string | null = null
  let currentLines: string[] = []

  for (const line of lines) {
    if (/^#{1,3} /.test(line)) {
      if (currentLines.length > 0) {
        sections.push({ heading: currentHeading, content: currentLines.join('\n') })
      }
      currentHeading = line.replace(/^#+\s*/, '')
      currentLines = [line]
    } else {
      currentLines.push(line)
    }
  }
  if (currentLines.length > 0) {
    sections.push({ heading: currentHeading, content: currentLines.join('\n') })
  }

  return sections.length > 0 ? sections : [{ heading: null, content: text }]
}

/** Sliding window split by character count. */
function splitOnSize(text: string, targetChars: number, overlapChars: number): string[] {
  if (text.length <= targetChars) return [text]

  const chunks: string[] = []
  let start = 0

  while (start < text.length) {
    let end = start + targetChars

    if (end < text.length) {
      // Try to break at a paragraph or sentence boundary
      const paragraphBreak = text.lastIndexOf('\n\n', end)
      const sentenceBreak = text.lastIndexOf('. ', end)
      const newlineBreak = text.lastIndexOf('\n', end)

      if (paragraphBreak > start + targetChars / 2) {
        end = paragraphBreak
      } else if (sentenceBreak > start + targetChars / 2) {
        end = sentenceBreak + 1
      } else if (newlineBreak > start + targetChars / 2) {
        end = newlineBreak
      }
    }

    chunks.push(text.slice(start, end))
    start = end - overlapChars
    if (start >= text.length) break
  }

  return chunks
}

/** Split text at code block or function boundaries. */
function splitOnCodeBoundaries(text: string): string[] {
  // Split at triple-backtick boundaries and H3 headers
  const segments: string[] = []
  const parts = text.split(/(```[\s\S]*?```)/m)

  for (const part of parts) {
    if (part.startsWith('```')) {
      // Keep code blocks whole
      segments.push(part)
    } else {
      // Split the prose on H3 headers
      const subparts = part.split(/(?=^### )/m)
      segments.push(...subparts)
    }
  }

  return segments.filter(s => s.trim())
}
