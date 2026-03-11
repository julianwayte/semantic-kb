/**
 * In-memory sliding-window rate limiter (per org, per endpoint, per calendar day).
 *
 * Production note: replace the in-memory store with Redis INCR + EXPIRE for
 * multi-instance deployments. The interface is identical — only the store changes.
 */

interface Window {
  count: number
  resetAt: number  // ms epoch
}

// Keyed by "{orgId}:{endpoint}:{YYYY-MM-DD}"
const store = new Map<string, Window>()

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetAt: number    // Unix seconds
  retryAfter: number // seconds until window resets (0 when allowed)
}

export function checkRateLimit(
  orgId: string,
  endpoint: string,
  limitPerDay: number,
): RateLimitResult {
  if (limitPerDay >= 1e9) {
    return { allowed: true, remaining: 1e9, resetAt: 0, retryAfter: 0 }
  }

  const now = Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  const today = new Date(now).toISOString().slice(0, 10)
  const key = `${orgId}:${endpoint}:${today}`

  let win = store.get(key)
  if (!win || now >= win.resetAt) {
    win = { count: 0, resetAt: now + dayMs }
  }

  win.count++
  store.set(key, win)

  const allowed = win.count <= limitPerDay
  const remaining = Math.max(0, limitPerDay - win.count)
  const resetAt = Math.ceil(win.resetAt / 1000)
  const retryAfter = allowed ? 0 : Math.ceil((win.resetAt - now) / 1000)

  return { allowed, remaining, resetAt, retryAfter }
}

/** Return standard rate-limit response headers. */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset':     String(result.resetAt),
    ...(result.retryAfter ? { 'Retry-After': String(result.retryAfter) } : {}),
  }
}
