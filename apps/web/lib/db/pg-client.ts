/**
 * Singleton pg Pool.
 * Works for both:
 *   - Supabase mode: DATABASE_URL = Supabase connection pooler URL
 *   - Postgres mode: DATABASE_URL = self-hosted Postgres URL
 *
 * Uses a global to survive Next.js HMR in development.
 */

import { Pool } from 'pg'

declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is required.\n' +
      '  Supabase: use the Session Pooler URL from Project Settings → Database\n' +
      '  Postgres: use postgresql://user:pass@host:5432/dbname',
    )
  }

  return new Pool({
    connectionString,
    // Supabase pooler requires SSL; for local Postgres set DATABASE_URL with ?sslmode=disable
    ssl: connectionString.includes('pooler.supabase.com')
      ? { rejectUnauthorized: false }
      : connectionString.includes('sslmode=disable')
      ? false
      : undefined,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  })
}

export function getPool(): Pool {
  if (!global.__pgPool) {
    global.__pgPool = createPool()
  }
  return global.__pgPool
}

/** Run a query and return all rows. */
export async function query<T = Record<string, unknown>>(
  sql: string,
  params?: unknown[],
): Promise<T[]> {
  const pool = getPool()
  const result = await pool.query(sql, params)
  return result.rows as T[]
}

/** Run a query and return the first row, or null. */
export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params?: unknown[],
): Promise<T | null> {
  const rows = await query<T>(sql, params)
  return rows[0] ?? null
}
