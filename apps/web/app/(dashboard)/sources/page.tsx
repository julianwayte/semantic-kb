import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import Link from 'next/link'
import { Plus, FolderOpen, ArrowRight } from 'lucide-react'
import { categoryLabel, categoryColor, formatDate } from '@/lib/utils'
import type { DocCategory } from '@/lib/types'

export default async function SourcesPage() {
  const user = await requireServerUser()
  const db = getDb()

  const sources = await db.sql<{
    id: string; name: string; category: string; description: string | null
    updated_at: string; document_count: bigint
  }>(
    `SELECT ds.*, COUNT(d.id) AS document_count
     FROM document_sources ds
     LEFT JOIN documents d ON d.source_id = ds.id
     WHERE ds.org_id = $1
     GROUP BY ds.id
     ORDER BY ds.created_at DESC`,
    [user.orgId],
  )

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Sources</h1>
          <p className="text-gray-500 text-sm mt-1">Organize documents by category and source</p>
        </div>
        <Link href="/sources/new" className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700">
          <Plus className="w-4 h-4" /> New Source
        </Link>
      </div>

      {!sources.length ? (
        <div className="bg-white border rounded-xl p-12 text-center">
          <FolderOpen className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="font-medium text-gray-700">No sources yet</p>
          <p className="text-sm text-gray-400 mb-4">Create a source to start organizing your documentation</p>
          <Link href="/sources/new" className="text-blue-600 text-sm font-medium hover:underline">Create your first source →</Link>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {sources.map(source => (
            <Link key={source.id} href={`/sources/${source.id}`} className="bg-white border rounded-xl p-5 hover:border-blue-300 transition-colors group">
              <div className="flex items-start justify-between mb-3">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${categoryColor(source.category as DocCategory)}`}>
                  {categoryLabel(source.category as DocCategory)}
                </span>
                <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-blue-400" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-1">{source.name}</h3>
              {source.description && <p className="text-sm text-gray-500 mb-3 line-clamp-2">{source.description}</p>}
              <div className="flex items-center gap-3 text-xs text-gray-400">
                <span>{Number(source.document_count)} document{Number(source.document_count) !== 1 ? 's' : ''}</span>
                <span>·</span>
                <span>Updated {formatDate(source.updated_at)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
