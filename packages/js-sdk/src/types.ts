// ─── Doc categories ───────────────────────────────────────────────────────────

export type DocCategory =
  | 'kb_article'
  | 'product_docs'
  | 'sdk'
  | 'swagger'
  | 'best_practices'

// ─── Search ───────────────────────────────────────────────────────────────────

export interface SearchOptions {
  query: string
  categories?: DocCategory[]
  limit?: number
  threshold?: number
  source_id?: string
}

export interface SearchResult {
  id: string
  document_id: string
  document_title: string
  category: DocCategory
  section: string | null
  content: string
  similarity: number
  url: string | null
  metadata: Record<string, unknown>
}

export interface SearchResponse {
  results: SearchResult[]
  query_id: string
}

// ─── Ask ──────────────────────────────────────────────────────────────────────

export interface AskOptions {
  question: string
  categories?: DocCategory[]
  context?: Record<string, unknown>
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

// ─── Endpoints (Swagger search) ───────────────────────────────────────────────

export interface EndpointSearchOptions {
  query: string
  source_id?: string
  limit?: number
  threshold?: number
}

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

export interface EndpointSearchResponse {
  results: EndpointResult[]
  query_id: string
}

// ─── Sources ──────────────────────────────────────────────────────────────────

export interface Source {
  id: string
  name: string
  category: DocCategory
  description: string | null
  document_count: number
  updated_at: string
}

export interface ListSourcesResponse {
  sources: Source[]
}

// ─── Documents ────────────────────────────────────────────────────────────────

export interface Document {
  id: string
  title: string
  category: DocCategory
  status: 'pending' | 'processing' | 'ready' | 'error'
  url: string | null
  word_count: number | null
  created_at: string
  updated_at: string
}

// ─── Feedback ─────────────────────────────────────────────────────────────────

export type FeedbackValue = 'helpful' | 'not_helpful'

// ─── Ingest ───────────────────────────────────────────────────────────────────

export interface IngestOptions {
  title: string
  content: string
  category: DocCategory
  source_id?: string
  url?: string
  metadata?: Record<string, unknown>
}

export interface IngestResponse {
  document_id: string
  job_id: string
  status: 'queued'
}

// ─── Client config ────────────────────────────────────────────────────────────

export interface SdhClientConfig {
  /** Your API key (prefix: sdh_). For frontend use, create a search-scoped key. */
  apiKey: string
  /** Base URL of your Semantic KB instance. */
  baseUrl: string
  /** Request timeout in milliseconds. Default: 30000 */
  timeout?: number
  /** Additional headers to include in every request. */
  headers?: Record<string, string>
}
