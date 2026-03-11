export type DocCategory = 'kb_article' | 'product_docs' | 'sdk' | 'swagger' | 'best_practices'
export type DocStatus = 'pending' | 'processing' | 'ready' | 'error'
export type JobStatus = 'queued' | 'running' | 'done' | 'failed'
export type UserRole = 'owner' | 'admin' | 'member' | 'viewer'
export type OrgPlan = 'free' | 'starter' | 'pro' | 'enterprise'
export type SearchMode = 'search' | 'ask'
export type ApiKeyScope = 'search' | 'ingest' | 'admin'

export interface Organization {
  id: string
  name: string
  slug: string
  plan: OrgPlan
  settings: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface UserProfile {
  id: string
  org_id: string
  role: UserRole
  created_at: string
}

export interface ApiKey {
  id: string
  org_id: string
  name: string
  key_hash: string
  key_prefix: string
  scopes: ApiKeyScope[]
  last_used: string | null
  expires_at: string | null
  created_at: string
  created_by: string | null
}

export interface DocumentSource {
  id: string
  org_id: string
  name: string
  category: DocCategory
  description: string | null
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
  // joined
  document_count?: number
}

export interface Document {
  id: string
  org_id: string
  source_id: string | null
  title: string
  content_raw: string | null
  url: string | null
  file_path: string | null
  file_type: string | null
  category: DocCategory
  metadata: Record<string, unknown>
  status: DocStatus
  word_count: number | null
  error_msg: string | null
  created_at: string
  updated_at: string
}

export interface DocumentChunk {
  id: string
  org_id: string
  document_id: string
  chunk_index: number
  content: string
  token_count: number | null
  metadata: Record<string, unknown>
  created_at: string
}

export interface IngestionJob {
  id: string
  org_id: string
  document_id: string
  status: JobStatus
  chunks_total: number | null
  chunks_done: number
  error: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string
}

export interface SearchLog {
  id: string
  org_id: string
  query: string
  mode: SearchMode
  results_count: number | null
  latency_ms: number | null
  feedback: 'helpful' | 'not_helpful' | null
  api_key_id: string | null
  created_at: string
}

// ─── Search / Ask response types ─────────────────────────────────────────────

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

export interface SearchResponse {
  results: SearchResult[]
  query_id: string
}

// ─── API request types ────────────────────────────────────────────────────────

export interface SearchRequest {
  query: string
  categories?: DocCategory[]
  limit?: number
  threshold?: number
  source_id?: string
}

export interface AskRequest {
  question: string
  categories?: DocCategory[]
  context?: Record<string, unknown>
}

export interface IngestDocumentRequest {
  title: string
  content: string
  category: DocCategory
  source_id?: string
  url?: string
  metadata?: Record<string, unknown>
}
