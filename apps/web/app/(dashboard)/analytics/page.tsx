import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { AnalyticsClient } from './client'
import { getLimits } from '@/lib/plan-limits'

export default async function AnalyticsPage() {
  const user = await requireServerUser()
  const db = getDb()

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const today = new Date().toISOString().slice(0, 10)
  const period = new Date().toISOString().slice(0, 7)

  const [logs, topQueries, docCount, chunkCount, org, todayCounts] = await Promise.all([
    db.sql<{ mode: string; created_at: string; feedback: string | null }>(
      `SELECT mode, created_at, feedback FROM search_logs
       WHERE org_id = $1 AND created_at >= $2
       ORDER BY created_at`,
      [user.orgId, thirtyDaysAgo],
    ),
    db.sql<{ query: string; mode: string }>(
      `SELECT query, mode FROM search_logs
       WHERE org_id = $1
       ORDER BY created_at DESC LIMIT 10`,
      [user.orgId],
    ),
    db.count('documents', { org_id: user.orgId, status: 'ready' }),
    db.count('document_chunks', { org_id: user.orgId }),
    db.selectOne<{ plan: string }>('organizations', { where: { id: user.orgId } }),
    db.sql<{ mode: string; cnt: bigint }>(
      `SELECT mode, COUNT(*) AS cnt FROM search_logs
       WHERE org_id = $1 AND created_at::date = $2::date
       GROUP BY mode`,
      [user.orgId, today],
    ),
  ])

  const plan = org?.plan ?? 'free'
  const limits = getLimits(plan)

  const todaySearches = Number(todayCounts.find(r => r.mode === 'search')?.cnt ?? 0)
  const todayAsks     = Number(todayCounts.find(r => r.mode === 'ask')?.cnt ?? 0)

  return (
    <AnalyticsClient
      logs={logs}
      topQueries={topQueries}
      docCount={docCount}
      chunkCount={chunkCount}
      period={period}
      plan={plan}
      limits={limits}
      todaySearches={todaySearches}
      todayAsks={todayAsks}
    />
  )
}
