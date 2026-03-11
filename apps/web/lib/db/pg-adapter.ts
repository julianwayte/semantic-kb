/**
 * DbAdapter implementation backed by node-postgres (pg).
 * Used for BOTH Supabase mode (pointing at Supabase's Postgres) and standalone Postgres.
 */

import { query, queryOne } from './pg-client.js'
import type {
  DbAdapter,
  SelectOpts,
  Where,
  ChunkMatch,
  MatchChunksParams,
  UsageStats,
} from './adapter.js'

// ─── WHERE clause builder ──────────────────────────────────────────────────────

function buildWhere(
  where: Where,
  startIndex = 1,
): { clause: string; params: unknown[] } {
  const parts: string[] = []
  const params: unknown[] = []
  let idx = startIndex

  for (const [col, val] of Object.entries(where)) {
    if (val === null || val === undefined) {
      parts.push(`${col} IS NULL`)
    } else if (Array.isArray(val)) {
      parts.push(`${col} = ANY($${idx})`)
      params.push(val)
      idx++
    } else {
      parts.push(`${col} = $${idx}`)
      params.push(val)
      idx++
    }
  }

  return {
    clause: parts.length ? `WHERE ${parts.join(' AND ')}` : '',
    params,
  }
}

// ─── Adapter ──────────────────────────────────────────────────────────────────

export const pgAdapter: DbAdapter = {
  async select<T>(table: string, opts: SelectOpts = {}): Promise<T[]> {
    const cols = opts.columns || '*'
    const { clause, params } = opts.where
      ? buildWhere(opts.where)
      : { clause: '', params: [] }

    const orderClause = opts.order
      ? `ORDER BY ${opts.order.column} ${opts.order.ascending === false ? 'DESC' : 'ASC'}`
      : ''
    const limitClause = opts.limit ? `LIMIT ${opts.limit}` : ''
    const offsetClause = opts.offset ? `OFFSET ${opts.offset}` : ''

    const sql = `SELECT ${cols} FROM ${table} ${clause} ${orderClause} ${limitClause} ${offsetClause}`.trim()
    return query<T>(sql, params)
  },

  async selectOne<T>(table: string, opts: SelectOpts): Promise<T | null> {
    const rows = await pgAdapter.select<T>(table, { ...opts, limit: 1 })
    return rows[0] ?? null
  },

  async count(table: string, where?: Where): Promise<number> {
    const { clause, params } = where
      ? buildWhere(where)
      : { clause: '', params: [] }
    const row = await queryOne<{ count: string }>(
      `SELECT COUNT(*) as count FROM ${table} ${clause}`,
      params,
    )
    return parseInt(row?.count || '0', 10)
  },

  async insert<T>(table: string, data: Record<string, unknown>): Promise<T> {
    const keys = Object.keys(data)
    const values = Object.values(data)
    const cols = keys.join(', ')
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ')
    const row = await queryOne<T>(
      `INSERT INTO ${table} (${cols}) VALUES (${placeholders}) RETURNING *`,
      values,
    )
    if (!row) throw new Error(`INSERT into ${table} returned no row`)
    return row
  },

  async insertMany(table: string, rows: Record<string, unknown>[]): Promise<void> {
    if (!rows.length) return

    const keys = Object.keys(rows[0])
    const cols = keys.join(', ')
    const allParams: unknown[] = []
    const rowPlaceholders = rows.map((row, rowIdx) => {
      const placeholders = keys.map((_, colIdx) => {
        allParams.push(row[keys[colIdx]])
        return `$${rowIdx * keys.length + colIdx + 1}`
      })
      return `(${placeholders.join(', ')})`
    })

    await query(
      `INSERT INTO ${table} (${cols}) VALUES ${rowPlaceholders.join(', ')}`,
      allParams,
    )
  },

  async update(table: string, where: Where, data: Record<string, unknown>): Promise<void> {
    const setKeys = Object.keys(data)
    const setValues = Object.values(data)
    const setClause = setKeys.map((k, i) => `${k} = $${i + 1}`).join(', ')

    const { clause: whereClause, params: whereParams } = buildWhere(where, setKeys.length + 1)

    await query(
      `UPDATE ${table} SET ${setClause} ${whereClause}`,
      [...setValues, ...whereParams],
    )
  },

  async delete(table: string, where: Where): Promise<void> {
    const { clause, params } = buildWhere(where)
    await query(`DELETE FROM ${table} ${clause}`, params)
  },

  async sql<T>(rawQuery: string, params?: unknown[]): Promise<T[]> {
    return query<T>(rawQuery, params)
  },

  async sqlOne<T>(rawQuery: string, params?: unknown[]): Promise<T | null> {
    return queryOne<T>(rawQuery, params)
  },

  async matchChunks(p: MatchChunksParams): Promise<ChunkMatch[]> {
    // Call the match_chunks SQL function directly
    const embeddingLiteral = `[${p.queryEmbedding.join(',')}]`
    return query<ChunkMatch>(
      `SELECT * FROM match_chunks($1::vector, $2, $3, $4, $5, $6)`,
      [
        embeddingLiteral,
        p.matchThreshold,
        p.matchCount,
        p.orgId,
        p.categories ?? null,
        p.sourceId ?? null,
      ],
    )
  },

  async usageStats(orgId: string, period: string): Promise<UsageStats> {
    const row = await queryOne<UsageStats>(
      `SELECT * FROM get_usage_stats($1, $2)`,
      [orgId, period],
    )
    return row ?? { search_count: 0, ask_count: 0, document_count: 0, chunk_count: 0 }
  },
}
