/**
 * Typed HTTP client for the Semantic KB REST API.
 * Used by all MCP tool handlers to make calls to /api/v1/*.
 */

export interface SearchResult {
  id: string
  document_id: string
  document_title: string
  category: string
  section: string | null
  content: string
  similarity: number
  url: string | null
  metadata: Record<string, unknown>
}

export interface Citation {
  source_num: number
  document_title: string
  section: string | null
  document_id: string
  url: string | null
}

export interface AskResponse {
  answer: string
  steps: string[]
  code_example: string | null
  confidence: 'high' | 'medium' | 'low'
  citations: Citation[]
  related_topics: string[]
  query_id: string
}

export interface SourceInfo {
  id: string
  name: string
  category: string
  description: string | null
  document_count: number
  created_at: string
  updated_at: string
}

export interface DocumentInfo {
  id: string
  title: string
  category: string
  url: string | null
  metadata: Record<string, unknown>
  status: string
  word_count: number | null
  created_at: string
  updated_at: string
  content_raw: string | null
}

export class SdhClient {
  private readonly apiKey: string
  private readonly baseUrl: string

  constructor(apiKey: string, baseUrl: string) {
    this.apiKey = apiKey
    this.baseUrl = baseUrl.replace(/\/$/, '')
  }

  private async request<T>(path: string, options?: RequestInit): Promise<T> {
    const url = `${this.baseUrl}${path}`
    const res = await fetch(url, {
      ...options,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': '@semantic-kb/mcp-server/1.0.0',
        ...options?.headers,
      },
    })

    if (!res.ok) {
      const body = await res.text()
      let message = `API error ${res.status}`
      try { message = JSON.parse(body).error || message } catch {}
      throw new Error(message)
    }

    return res.json() as Promise<T>
  }

  async search(opts: {
    query: string
    categories?: string[]
    limit?: number
    threshold?: number
    source_id?: string
  }): Promise<{ results: SearchResult[]; query_id: string }> {
    return this.request('/search', {
      method: 'POST',
      body: JSON.stringify(opts),
    })
  }

  async ask(opts: {
    question: string
    categories?: string[]
    context?: Record<string, unknown>
  }): Promise<AskResponse> {
    return this.request('/ask', {
      method: 'POST',
      body: JSON.stringify(opts),
    })
  }

  async listSources(): Promise<{ sources: SourceInfo[] }> {
    return this.request('/sources')
  }

  async getDocument(documentId: string): Promise<DocumentInfo> {
    return this.request(`/documents/${documentId}`)
  }
}

/** Build a SdhClient from environment variables. Throws if required vars are missing. */
export function clientFromEnv(): SdhClient {
  const apiKey = process.env.SDH_API_KEY
  const baseUrl = process.env.SDH_BASE_URL || 'https://your-app.vercel.app/api/v1'

  if (!apiKey) {
    throw new Error(
      'SDH_API_KEY environment variable is required.\n' +
      'Set it to your Semantic KB API key (starts with sdh_).',
    )
  }

  return new SdhClient(apiKey, baseUrl)
}
