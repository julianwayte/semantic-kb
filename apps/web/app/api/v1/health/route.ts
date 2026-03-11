/**
 * GET /api/v1/health
 * Public health check endpoint. No auth required.
 * Used by the status page and external uptime monitors.
 */
import { NextResponse } from 'next/server'
import { getDb } from '@/lib/db'

export async function GET() {
  const start = Date.now()
  const checks: Record<string, { status: 'ok' | 'error'; latency_ms?: number; error?: string }> = {}

  // Database check
  try {
    const db = getDb()
    await db.sql('SELECT 1')
    checks.database = { status: 'ok', latency_ms: Date.now() - start }
  } catch (err) {
    checks.database = { status: 'error', error: 'Database unreachable' }
  }

  const allOk = Object.values(checks).every(c => c.status === 'ok')

  return NextResponse.json(
    {
      status: allOk ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      checks,
      version: process.env.npm_package_version ?? '1.0.0',
    },
    { status: allOk ? 200 : 503 },
  )
}
