import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Plus, FileText, ArrowLeft } from 'lucide-react'
import { categoryLabel, categoryColor, formatDate } from '@/lib/utils'
import { GitHubSyncPanel } from '@/components/github-sync-panel'
import type { DocCategory, DocStatus } from '@/lib/types'

export default async function SourceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const user = await requireServerUser()
  const db = getDb()

  const [source, org] = await Promise.all([
    db.selectOne<{
      id: string; name: string; category: string; description: string | null
      metadata: Record<string, unknown>
    }>('document_sources', { where: { id, org_id: user.orgId } }),
    db.selectOne<{ settings: Record<string, unknown> }>(
      'organizations', { where: { id: user.orgId } }
    ),
  ])

  if (!source) notFound()

  const documents = await db.select<{
    id: string; title: string; status: string; word_count: number | null
    created_at: string; updated_at: string; file_type: string | null
  }>('documents', {
    where: { source_id: id },
    columns: 'id, title, status, word_count, created_at, updated_at, file_type',
    order: { column: 'created_at', ascending: false },
  })

  const statusStyles: Record<DocStatus, string> = {
    ready: 'bg-green-100 text-green-700',
    processing: 'bg-blue-100 text-blue-700',
    pending: 'bg-gray-100 text-gray-600',
    error: 'bg-red-100 text-red-700',
  }

  const githubConfig = (source.metadata?.github as {
    repo: string; branch: string; path_pattern: string
    webhook_secret?: string; last_synced_at?: string
  } | undefined) ?? null

  const githubConnected = Boolean(
    (org?.settings?.github as Record<string, unknown> | undefined)?.access_token
  )

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <Link href="/sources" className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-600 mb-6">
        <ArrowLeft className="w-4 h-4" /> Sources
      </Link>

      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${categoryColor(source.category as DocCategory)}`}>
              {categoryLabel(source.category as DocCategory)}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{source.name}</h1>
          {source.description && <p className="text-gray-500 text-sm mt-1">{source.description}</p>}
        </div>
        <Link
          href={`/sources/${id}/ingest`}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          <Plus className="w-4 h-4" />
          Add Documents
        </Link>
      </div>

      {/* Documents list */}
      {!documents.length ? (
        <div className="bg-white border rounded-xl p-12 text-center">
          <FileText className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="font-medium text-gray-700">No documents in this source</p>
          <p className="text-sm text-gray-400 mb-4">Add documents to start indexing</p>
          <Link href={`/sources/${id}/ingest`} className="text-blue-600 text-sm font-medium hover:underline">
            Add documents →
          </Link>
        </div>
      ) : (
        <div className="bg-white border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b bg-gray-50">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Title</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Words</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Added</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {documents.map(doc => (
                <tr key={doc.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link href={`/documents/${doc.id}`} className="text-gray-800 hover:text-blue-600 font-medium">
                      {doc.title}
                    </Link>
                    {doc.file_type && (
                      <span className="ml-2 text-xs text-gray-400 font-mono">.{doc.file_type}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusStyles[doc.status as DocStatus]}`}>
                      {doc.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{doc.word_count?.toLocaleString() ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(doc.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* GitHub Sync */}
      <GitHubSyncPanel
        sourceId={id}
        githubConfig={githubConfig}
        githubConnected={githubConnected}
      />
    </div>
  )
}
