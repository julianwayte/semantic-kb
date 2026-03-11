import type {
  SdhClientConfig,
  SearchOptions, SearchResponse,
  AskOptions, AskResponse,
  EndpointSearchOptions, EndpointSearchResponse,
  ListSourcesResponse,
  Document,
  FeedbackValue,
  IngestOptions, IngestResponse,
} from './types.js'
import { SdhError } from './errors.js'

export class SdhClient {
  private readonly apiKey: string
  private readonly baseUrl: string
  private readonly timeout: number
  private readonly extraHeaders: Record<string, string>

  constructor(config: SdhClientConfig) {
    this.apiKey      = config.apiKey
    this.baseUrl     = config.baseUrl.replace(/\/$/, '')
    this.timeout     = config.timeout ?? 30_000
    this.extraHeaders = config.headers ?? {}
  }

  // ─── Core fetch ─────────────────────────────────────────────────────────────

  private async fetch<T>(path: string, init: RequestInit = {}): Promise<T> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeout)

    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
          ...this.extraHeaders,
          ...(init.headers as Record<string, string> ?? {}),
        },
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string }
        throw new SdhError(
          body.error ?? `Request failed: ${res.statusText}`,
          res.status,
        )
      }

      return res.json() as Promise<T>
    } finally {
      clearTimeout(timer)
    }
  }

  // ─── Search ──────────────────────────────────────────────────────────────────

  /**
   * Semantic search across indexed documentation.
   * Returns ranked chunks with similarity scores.
   */
  async search(options: SearchOptions): Promise<SearchResponse> {
    return this.fetch<SearchResponse>('/api/v1/search', {
      method: 'POST',
      body: JSON.stringify(options),
    })
  }

  // ─── Ask ─────────────────────────────────────────────────────────────────────

  /**
   * Ask a natural language question. Returns a structured AI-synthesized answer
   * with steps, code examples, citations, and confidence score.
   */
  async ask(options: AskOptions): Promise<AskResponse> {
    return this.fetch<AskResponse>('/api/v1/ask', {
      method: 'POST',
      body: JSON.stringify(options),
    })
  }

  // ─── Endpoint search ─────────────────────────────────────────────────────────

  /**
   * Semantic search restricted to Swagger/OpenAPI docs.
   * Returns structured endpoint results with method, path, summary.
   */
  async searchEndpoints(options: EndpointSearchOptions): Promise<EndpointSearchResponse> {
    return this.fetch<EndpointSearchResponse>('/api/v1/endpoints', {
      method: 'POST',
      body: JSON.stringify(options),
    })
  }

  // ─── Sources ─────────────────────────────────────────────────────────────────

  /** List all document sources for your organization. */
  async listSources(): Promise<ListSourcesResponse> {
    return this.fetch<ListSourcesResponse>('/api/v1/sources')
  }

  // ─── Documents ───────────────────────────────────────────────────────────────

  /** Get a single document by ID. */
  async getDocument(id: string): Promise<Document> {
    return this.fetch<Document>(`/api/v1/documents/${id}`)
  }

  // ─── Feedback ────────────────────────────────────────────────────────────────

  /** Submit feedback for a search or ask result. */
  async submitFeedback(queryId: string, feedback: FeedbackValue): Promise<void> {
    await this.fetch<unknown>('/api/v1/search/feedback', {
      method: 'POST',
      body: JSON.stringify({ query_id: queryId, feedback }),
    })
  }

  // ─── Ingest ──────────────────────────────────────────────────────────────────

  /**
   * Ingest a new document. Requires an API key with `ingest` scope.
   * The document will be parsed, chunked, embedded, and indexed asynchronously.
   */
  async ingest(options: IngestOptions): Promise<IngestResponse> {
    return this.fetch<IngestResponse>('/api/v1/ingest/document', {
      method: 'POST',
      body: JSON.stringify(options),
    })
  }

  /** Poll the status of an ingestion job. */
  async getJobStatus(jobId: string): Promise<{ id: string; status: string; chunks_done: number; chunks_total: number | null }> {
    return this.fetch(`/api/v1/ingest/jobs/${jobId}`)
  }
}
