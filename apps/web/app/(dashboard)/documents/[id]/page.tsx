import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { categoryLabel, categoryColor, formatDate } from '@/lib/utils'
import { ReIngestButton } from '@/components/reingest-button'
import type { DocCategory, DocStatus } from '@/lib/types'

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const user = await requireServerUser()
  const db = getDb()

  const [doc, chunks] = await Promise.all([
    db.selectOne<{
      id: string; title: string; category: string; status: string
      word_count: number | null; created_at: string; url: string | null
      error_msg: string | null; metadata: Record<string, unknown>
    }>('documents', { where: { id, org_id: user.orgId } }),
    db.select<{
      id: string; chunk_index: number; content: string; token_count: number
      metadata: Record<string, unknown>
    }>('document_chunks', {
      where: { document_id: id },
      columns: 'id, chunk_index, content, token_count, metadata',
      order: { column: 'chunk_index', ascending: true },
    }),
  ])

  if (!doc) notFound()

  const statusStyles: Record<DocStatus, string> = {
    ready: 'bg-green-100 text-green-700',
    processing: 'bg-blue-100 text-blue-700',
    pending: 'bg-gray-100 text-gray-600',
    error: 'bg-red-100 text-red-700',
  }

  const isSwagger = doc.category === 'swagger'

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <Link href="/documents" className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-600 mb-6">
        <ArrowLeft className="w-4 h-4" /> Documents
      </Link>

      <div className="bg-white border rounded-xl p-6 mb-6">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${categoryColor(doc.category as DocCategory)}`}>
                {categoryLabel(doc.category as DocCategory)}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusStyles[doc.status as DocStatus]}`}>
                {doc.status}
              </span>
              {isSwagger && doc.metadata?.spec_version && (
                <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-purple-100 text-purple-700">
                  OpenAPI {doc.metadata.spec_version as string}
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-gray-900">{doc.title}</h1>
            {isSwagger && doc.metadata?.api_version && (
              <p className="text-sm text-gray-400 mt-0.5">v{doc.metadata.api_version as string}</p>
            )}
            {doc.url && (
              <a href={doc.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-blue-500 hover:underline mt-1">
                <ExternalLink className="w-3 h-3" /> {doc.url}
              </a>
            )}
            {isSwagger && doc.metadata?.base_url && (
              <p className="text-xs text-gray-400 mt-1 font-mono">{doc.metadata.base_url as string}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-4 border-t text-sm">
          <div>
            <p className="text-gray-400 text-xs mb-0.5">{isSwagger ? 'Endpoints' : 'Word count'}</p>
            <p className="font-medium">
              {isSwagger
                ? (doc.metadata?.operation_count as number ?? chunks.length)
                : (doc.word_count?.toLocaleString() ?? '—')}
            </p>
          </div>
          <div>
            <p className="text-gray-400 text-xs mb-0.5">Chunks</p>
            <p className="font-medium">{chunks.length}</p>
          </div>
          <div>
            <p className="text-gray-400 text-xs mb-0.5">Added</p>
            <p className="font-medium">{formatDate(doc.created_at)}</p>
          </div>
        </div>

        {isSwagger && doc.metadata?.tags && (doc.metadata.tags as string[]).length > 0 && (
          <div className="mt-4 pt-4 border-t">
            <p className="text-xs text-gray-400 mb-2">Tag groups</p>
            <div className="flex flex-wrap gap-1.5">
              {(doc.metadata.tags as string[]).map(tag => (
                <span key={tag} className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">{tag}</span>
              ))}
            </div>
          </div>
        )}

        {doc.error_msg && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
            Error: {doc.error_msg}
          </div>
        )}

        <div className="mt-4 pt-4 border-t flex justify-end">
          <ReIngestButton documentId={id} status={doc.status} />
        </div>
      </div>

      {/* Swagger endpoint view vs raw chunk view */}
      {chunks.length > 0 && (
        isSwagger
          ? <SwaggerEndpointList chunks={chunks} />
          : <RawChunkList chunks={chunks} />
      )}
    </div>
  )
}

// ─── Swagger endpoint cards ───────────────────────────────────────────────────

const METHOD_STYLES: Record<string, string> = {
  GET:     'bg-green-100 text-green-700 border-green-200',
  POST:    'bg-blue-100 text-blue-700 border-blue-200',
  PUT:     'bg-yellow-100 text-yellow-700 border-yellow-200',
  PATCH:   'bg-orange-100 text-orange-700 border-orange-200',
  DELETE:  'bg-red-100 text-red-700 border-red-200',
  HEAD:    'bg-gray-100 text-gray-600 border-gray-200',
  OPTIONS: 'bg-gray-100 text-gray-600 border-gray-200',
}

interface ChunkRow {
  id: string
  chunk_index: number
  content: string
  token_count: number
  metadata: Record<string, unknown>
}

function SwaggerEndpointList({ chunks }: { chunks: ChunkRow[] }) {
  // Separate overview chunk from endpoint chunks
  const overview = chunks.find(c => !(c.metadata.method))
  const endpoints = chunks.filter(c => c.metadata.method)

  return (
    <div>
      <h2 className="font-semibold text-gray-900 mb-3">
        {endpoints.length} Endpoint{endpoints.length !== 1 ? 's' : ''}
      </h2>

      {overview && (
        <div className="bg-white border rounded-xl p-4 mb-4 text-sm text-gray-600 whitespace-pre-wrap">
          {overview.content}
        </div>
      )}

      <div className="space-y-3">
        {endpoints.map(chunk => {
          const meta = chunk.metadata
          const method = meta.method as string
          const path = meta.path as string
          const tags = meta.tags as string[] | undefined
          const operationId = meta.operation_id as string | undefined
          const deprecated = meta.deprecated as boolean | undefined

          // Extract summary from content
          const summaryMatch = chunk.content.match(/^Summary: (.+)$/m)
          const summary = summaryMatch?.[1]?.trim()

          // Extract responses
          const responseLines: string[] = []
          const inResponses = chunk.content.split('\n')
          let capturingResponses = false
          for (const line of inResponses) {
            if (line === 'Responses:') { capturingResponses = true; continue }
            if (capturingResponses) {
              if (line.match(/^  \d/)) responseLines.push(line.trim())
              else if (line && !line.startsWith(' ')) break
            }
          }

          // Extract param counts
          const paramLines = chunk.content.match(/^  - .+$/mg) || []

          return (
            <div key={chunk.id} className={`bg-white border rounded-xl p-4 ${deprecated ? 'opacity-60' : ''}`}>
              <div className="flex items-start gap-3 mb-2">
                <span className={`text-xs font-bold px-2 py-0.5 rounded border font-mono shrink-0 ${METHOD_STYLES[method] || 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                  {method}
                </span>
                <code className="text-sm font-mono text-gray-800 break-all">{path}</code>
                {deprecated && (
                  <span className="ml-auto text-xs text-orange-500 font-medium shrink-0">Deprecated</span>
                )}
              </div>

              {summary && <p className="text-sm text-gray-600 mb-2">{summary}</p>}

              <div className="flex items-center gap-4 text-xs text-gray-400">
                {paramLines.length > 0 && (
                  <span>{paramLines.length} param{paramLines.length !== 1 ? 's' : ''}</span>
                )}
                {responseLines.length > 0 && (
                  <span className="flex items-center gap-1">
                    {responseLines.map(r => {
                      const code = r.split(':')[0]
                      const isOk = code.startsWith('2')
                      return (
                        <span key={code} className={`px-1.5 py-0.5 rounded font-mono ${isOk ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500'}`}>
                          {code}
                        </span>
                      )
                    })}
                  </span>
                )}
                {operationId && <span className="font-mono">{operationId}</span>}
                {tags && tags.length > 0 && (
                  <span className="flex gap-1 ml-auto">
                    {tags.map(t => (
                      <span key={t} className="bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">{t}</span>
                    ))}
                  </span>
                )}
                <span className="ml-auto">~{chunk.token_count} tokens</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Raw chunk list (non-swagger docs) ───────────────────────────────────────

function RawChunkList({ chunks }: { chunks: ChunkRow[] }) {
  return (
    <div>
      <h2 className="font-semibold text-gray-900 mb-3">{chunks.length} Chunks</h2>
      <div className="space-y-3">
        {chunks.map(chunk => (
          <div key={chunk.id} className="bg-white border rounded-xl p-4">
            <div className="flex items-center gap-3 mb-2">
              <span className="text-xs font-mono bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                #{chunk.chunk_index}
              </span>
              {chunk.metadata?.section && (
                <span className="text-xs text-gray-500">{chunk.metadata.section as string}</span>
              )}
              <span className="text-xs text-gray-400 ml-auto">~{chunk.token_count} tokens</span>
            </div>
            <p className="text-sm text-gray-700 whitespace-pre-wrap">{chunk.content}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
