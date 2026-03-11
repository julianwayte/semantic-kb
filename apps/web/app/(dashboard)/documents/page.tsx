import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import Link from 'next/link'
import { FileText } from 'lucide-react'
import { categoryLabel, categoryColor, formatDate } from '@/lib/utils'
import type { DocCategory, DocStatus } from '@/lib/types'

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; status?: string }>
}) {
  const { category, status } = await searchParams
  const user = await requireServerUser()
  const db = getDb()

  const conditions: string[] = ['d.org_id = $1']
  const values: unknown[] = [user.orgId]

  if (category) {
    conditions.push(`d.category = $${values.length + 1}`)
    values.push(category)
  }
  if (status) {
    conditions.push(`d.status = $${values.length + 1}`)
    values.push(status)
  }

  const documents = await db.sql<{
    id: string; title: string; category: string; status: string
    word_count: number | null; created_at: string; source_id: string | null
    source_name: string | null
  }>(
    `SELECT d.id, d.title, d.category, d.status, d.word_count, d.created_at,
            d.source_id, ds.name AS source_name
     FROM documents d
     LEFT JOIN document_sources ds ON ds.id = d.source_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY d.created_at DESC
     LIMIT 100`,
    values,
  )

  const statusStyles: Record<string, string> = {
    ready: 'bg-green-100 text-green-700',
    processing: 'bg-blue-100 text-blue-700',
    pending: 'bg-gray-100 text-gray-600',
    error: 'bg-red-100 text-red-700',
  }

  const CATEGORIES: DocCategory[] = ['kb_article', 'product_docs', 'sdk', 'swagger', 'best_practices']

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Documents</h1>
        <p className="text-gray-500 text-sm mt-1">{documents.length} documents</p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 mb-5">
        {CATEGORIES.map(cat => (
          <Link
            key={cat}
            href={`/documents?category=${cat}`}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              category === cat
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
            }`}
          >
            {categoryLabel(cat)}
          </Link>
        ))}
        {category && (
          <Link href="/documents" className="px-3 py-1 rounded-full text-xs text-gray-400 hover:text-gray-600">
            Clear
          </Link>
        )}
      </div>

      {!documents.length ? (
        <div className="bg-white border rounded-xl p-12 text-center">
          <FileText className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="font-medium text-gray-700">No documents yet</p>
          <p className="text-sm text-gray-400">Add documents via a source to get started</p>
        </div>
      ) : (
        <div className="bg-white border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b bg-gray-50">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Title</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Category</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Source</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Words</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Added</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {documents.map(doc => (
                <tr key={doc.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link href={`/documents/${doc.id}`} className="text-gray-800 hover:text-blue-600 font-medium truncate max-w-xs block">
                      {doc.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${categoryColor(doc.category as DocCategory)}`}>
                      {categoryLabel(doc.category as DocCategory)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{doc.source_name || '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusStyles[doc.status] || statusStyles.pending}`}>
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
    </div>
  )
}
