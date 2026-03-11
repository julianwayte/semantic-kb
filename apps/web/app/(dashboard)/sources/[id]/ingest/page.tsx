import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { IngestForm } from '@/components/ingest-form'
import { categoryLabel } from '@/lib/utils'
import type { DocCategory } from '@/lib/types'

export default async function IngestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await requireServerUser()
  const db = getDb()

  const source = await db.selectOne<{ id: string; name: string; category: string }>(
    'document_sources',
    { where: { id, org_id: user.orgId } },
  )

  if (!source) notFound()

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <Link href={`/sources/${id}`} className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-600 mb-6">
        <ArrowLeft className="w-4 h-4" /> {source.name}
      </Link>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Add Documents</h1>
      <p className="text-gray-500 text-sm mb-6">
        Documents will be parsed, chunked, and vectorized automatically.
        Category: <strong>{categoryLabel(source.category as DocCategory)}</strong>
      </p>
      <IngestForm sourceId={id} category={source.category as DocCategory} />
    </div>
  )
}
