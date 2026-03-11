/**
 * Database adapter interface.
 * Both Supabase (via its Postgres connection string) and standalone Postgres
 * use the same pg-based implementation — the only difference is the DATABASE_URL.
 */

export type Where = Record<string, unknown>

export interface SelectOpts {
  columns?: string
  where?: Where
  order?: { column: string; ascending?: boolean }
  limit?: number
  offset?: number
}

export interface ChunkMatch {
  id: string
  document_id: string
  content: string
  metadata: Record<string, unknown>
  similarity: number
  doc_title: string
  doc_url: string | null
  category: string
}

export interface MatchChunksParams {
  queryEmbedding: number[]
  matchThreshold: number
  matchCount: number
  orgId: string
  categories?: string[] | null
  sourceId?: string | null
}

export interface UsageStats {
  search_count: number | bigint
  ask_count: number | bigint
  document_count: number | bigint
  chunk_count: number | bigint
}

export interface DbAdapter {
  /** SELECT with simple equality filters */
  select<T = Record<string, unknown>>(table: string, opts?: SelectOpts): Promise<T[]>

  /** SELECT … LIMIT 1 — returns null if not found */
  selectOne<T = Record<string, unknown>>(table: string, opts: SelectOpts): Promise<T | null>

  /** COUNT(*) */
  count(table: string, where?: Where): Promise<number>

  /** INSERT … RETURNING * */
  insert<T = Record<string, unknown>>(table: string, data: Record<string, unknown>): Promise<T>

  /** INSERT (multiple rows, no return) */
  insertMany(table: string, rows: Record<string, unknown>[]): Promise<void>

  /** UPDATE … WHERE */
  update(table: string, where: Where, data: Record<string, unknown>): Promise<void>

  /** DELETE … WHERE */
  delete(table: string, where: Where): Promise<void>

  /** Arbitrary SQL query — returns rows */
  sql<T = Record<string, unknown>>(query: string, params?: unknown[]): Promise<T[]>

  /** Arbitrary SQL query — returns first row or null */
  sqlOne<T = Record<string, unknown>>(query: string, params?: unknown[]): Promise<T | null>

  /** Vector similarity search via match_chunks() */
  matchChunks(params: MatchChunksParams): Promise<ChunkMatch[]>

  /** Monthly usage stats via get_usage_stats() */
  usageStats(orgId: string, period: string): Promise<UsageStats>
}
