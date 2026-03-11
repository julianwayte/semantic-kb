import crypto from 'crypto'
import { getDb } from './db'
import { getLimits } from './plan-limits'
import { checkRateLimit, rateLimitHeaders } from './rate-limit'
import type { ApiKeyScope } from './types'
import { NextResponse } from 'next/server'

const PREFIX = 'sdh_'

export function generateApiKey(): { key: string; hash: string; prefix: string } {
  const raw = crypto.randomBytes(32).toString('hex')
  const key = `${PREFIX}${raw}`
  return { key, hash: hashKey(key), prefix: key.slice(0, 12) }
}

export function hashKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex')
}

export interface ValidatedKey {
  orgId: string
  scopes: ApiKeyScope[]
  keyId: string
  plan: string
}

export async function validateApiKey(
  authHeader: string | null,
): Promise<ValidatedKey | null> {
  if (!authHeader?.startsWith('Bearer ')) return null

  const key = authHeader.slice(7).trim()
  if (!key.startsWith(PREFIX)) return null

  const hash = hashKey(key)
  const db = getDb()

  // Join with organizations to get plan in one query
  const row = await db.sqlOne<{
    id: string; org_id: string; scopes: string[]; expires_at: string | null; plan: string
  }>(
    `SELECT ak.id, ak.org_id, ak.scopes, ak.expires_at, o.plan
     FROM api_keys ak
     JOIN organizations o ON o.id = ak.org_id
     WHERE ak.key_hash = $1`,
    [hash],
  )

  if (!row) return null
  if (row.expires_at && new Date(row.expires_at) < new Date()) return null

  db.update('api_keys', { id: row.id }, { last_used: new Date().toISOString() }).catch(() => {})

  return { orgId: row.org_id, scopes: row.scopes as ApiKeyScope[], keyId: row.id, plan: row.plan }
}

export function hasScope(scopes: ApiKeyScope[], required: ApiKeyScope): boolean {
  return scopes.includes(required) || scopes.includes('admin')
}

/**
 * Validate the API key and check rate limit for the given endpoint.
 * Returns a 401/403/429 NextResponse on failure, or null on success.
 *
 * Usage in route handlers:
 *   const [auth, err] = await validateWithRateLimit(req, 'search')
 *   if (err) return err
 */
export async function validateWithRateLimit(
  authHeader: string | null,
  endpoint: 'search' | 'ask' | 'ingest' | 'endpoints',
  requiredScope: ApiKeyScope = 'search',
): Promise<[ValidatedKey, null] | [null, NextResponse]> {
  const auth = await validateApiKey(authHeader)
  if (!auth) {
    return [null, NextResponse.json({ error: 'Unauthorized' }, { status: 401 })]
  }
  if (!hasScope(auth.scopes, requiredScope)) {
    return [null, NextResponse.json({ error: 'Insufficient scope' }, { status: 403 })]
  }

  const limits = getLimits(auth.plan)
  const limitMap: Record<string, number> = {
    search:    limits.searchPerDay,
    ask:       limits.askPerDay,
    ingest:    limits.ingestPerDay,
    endpoints: limits.searchPerDay,
  }

  const result = checkRateLimit(auth.orgId, endpoint, limitMap[endpoint] ?? 100)
  if (!result.allowed) {
    return [null, NextResponse.json(
      { error: 'Rate limit exceeded', reset_at: result.resetAt, plan: auth.plan },
      { status: 429, headers: rateLimitHeaders(result) },
    )]
  }

  return [auth, null]
}
