import { NextResponse } from 'next/server'

/**
 * CORS headers added to all public v1 API routes.
 * Allows the @semantic-kb/react widget to be embedded on any customer domain.
 * Auth is enforced per-request via API key — CORS is safe to open broadly.
 */
export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
} as const

/** Add CORS headers to an existing NextResponse. */
export function withCors(res: NextResponse): NextResponse {
  Object.entries(CORS_HEADERS).forEach(([k, v]) => res.headers.set(k, v))
  return res
}

/** Handle OPTIONS preflight request. */
export function corsOptions(): NextResponse {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS })
}
