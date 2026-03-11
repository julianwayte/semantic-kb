/**
 * Export a single `getDb()` function that returns the configured DbAdapter.
 *
 * DB_PROVIDER=supabase  →  pg pointing at Supabase Postgres (DATABASE_URL = pooler URL)
 * DB_PROVIDER=postgres  →  pg pointing at self-hosted Postgres (DATABASE_URL = pg URL)
 *
 * Both use the same pg-based adapter; the only difference is the connection string.
 */

export { pgAdapter as getDb } from './pg-adapter.js'
export type { DbAdapter, ChunkMatch, MatchChunksParams, UsageStats, SelectOpts, Where } from './adapter.js'
