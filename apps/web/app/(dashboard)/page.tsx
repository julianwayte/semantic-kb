import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import Link from 'next/link'
import { FileText, FolderOpen, Zap, Plus, ArrowRight, Search } from 'lucide-react'
import { formatRelative } from '@/lib/utils'

export default async function DashboardPage() {
  const user = await requireServerUser()
  const db = getDb()

  const [docCount, sourceCount, chunkCount, recentJobs] = await Promise.all([
    db.count('documents', { org_id: user.orgId, status: 'ready' }),
    db.count('document_sources', { org_id: user.orgId }),
    db.count('document_chunks', { org_id: user.orgId }),
    db.sql<{ id: string; status: string; created_at: string; doc_title: string }>(
      `SELECT j.id, j.status, j.created_at, d.title AS doc_title
       FROM ingestion_jobs j
       JOIN documents d ON d.id = j.document_id
       WHERE j.org_id = $1
       ORDER BY j.created_at DESC LIMIT 5`,
      [user.orgId],
    ),
  ])

  const org = await db.selectOne<{ name: string }>('organizations', { where: { id: user.orgId } })

  const stats = [
    { label: 'Documents', value: docCount, icon: FileText, href: '/documents' },
    { label: 'Sources', value: sourceCount, icon: FolderOpen, href: '/sources' },
    { label: 'Chunks indexed', value: chunkCount, icon: Zap, href: '/documents' },
  ]

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{org?.name || 'Your Org'}</h1>
          <p className="text-gray-500 text-sm mt-0.5">Welcome back, {user.email}</p>
        </div>
        <Link href="/sources/new" className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700">
          <Plus className="w-4 h-4" /> Add Documents
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-4 mb-8">
        {stats.map(s => (
          <Link key={s.label} href={s.href} className="bg-white rounded-xl border p-5 hover:border-blue-300 transition-colors group">
            <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center group-hover:bg-blue-100 mb-3">
              <s.icon className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{s.value.toLocaleString()}</div>
            <div className="text-sm text-gray-500 mt-0.5">{s.label}</div>
          </Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900">Recent Ingestion Jobs</h2>
            <Link href="/documents" className="text-xs text-blue-600 hover:underline flex items-center gap-1">
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {!recentJobs.length ? (
            <p className="text-sm text-gray-400 py-4 text-center">No ingestion jobs yet</p>
          ) : (
            <div className="space-y-3">
              {recentJobs.map(job => (
                <div key={job.id} className="flex items-center justify-between py-2 border-b last:border-0">
                  <div>
                    <div className="text-sm font-medium text-gray-800 truncate max-w-[200px]">{job.doc_title}</div>
                    <div className="text-xs text-gray-400">{formatRelative(job.created_at)}</div>
                  </div>
                  <StatusBadge status={job.status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border p-5">
          <h2 className="font-semibold text-gray-900 mb-4">Quick Actions</h2>
          <div className="space-y-2">
            {[
              { href: '/search', label: 'Open Search Playground', icon: Search, desc: 'Test semantic search and AI answers' },
              { href: '/sources/new', label: 'Create a Source', icon: FolderOpen, desc: 'Group documents by category' },
              { href: '/api-keys', label: 'Manage API Keys', icon: Zap, desc: 'Connect your SaaS product' },
            ].map(action => (
              <Link key={action.href} href={action.href} className="flex items-center gap-4 p-3 rounded-lg hover:bg-gray-50 transition-colors group">
                <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center group-hover:bg-blue-50">
                  <action.icon className="w-4 h-4 text-gray-600 group-hover:text-blue-600" />
                </div>
                <div>
                  <div className="text-sm font-medium text-gray-800">{action.label}</div>
                  <div className="text-xs text-gray-400">{action.desc}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-300 ml-auto group-hover:text-blue-400" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    done: 'bg-green-100 text-green-700', running: 'bg-blue-100 text-blue-700',
    queued: 'bg-gray-100 text-gray-600', failed: 'bg-red-100 text-red-700',
  }
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${styles[status] || styles.queued}`}>{status}</span>
}
