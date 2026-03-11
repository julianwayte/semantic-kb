'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Upload, Link2, Code2, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DocCategory } from '@/lib/types'

type Tab = 'upload' | 'url' | 'api'

interface Props {
  sourceId: string
  category: DocCategory
}

interface JobStatus {
  jobId: string
  documentId: string
  status: string
  chunks_total: number | null
  chunks_done: number
}

export function IngestForm({ sourceId, category }: Props) {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('upload')
  const [loading, setLoading] = useState(false)
  const [job, setJob] = useState<JobStatus | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Upload tab state
  const [dragOver, setDragOver] = useState(false)

  // URL tab state
  const [urls, setUrls] = useState('')

  // Manual text tab state
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')

  async function pollJob(jobId: string) {
    const interval = setInterval(async () => {
      const res = await fetch(`/api/internal/jobs/${jobId}`)
      if (!res.ok) { clearInterval(interval); return }
      const data = await res.json()
      setJob(prev => ({ ...prev!, ...data, jobId }))
      if (data.status === 'done' || data.status === 'failed') {
        clearInterval(interval)
        if (data.status === 'done') {
          toast.success('Document ingested successfully')
          router.refresh()
        } else {
          toast.error(`Ingestion failed: ${data.error}`)
        }
      }
    }, 1500)
  }

  async function ingestDocument(title: string, content: string, fileType = 'md', url?: string) {
    setLoading(true)
    try {
      const res = await fetch('/api/internal/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content, category, sourceId, fileType, url }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)

      setJob({ jobId: data.job_id, documentId: data.document_id, status: 'queued', chunks_total: null, chunks_done: 0 })
      pollJob(data.job_id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Ingestion failed')
    } finally {
      setLoading(false)
    }
  }

  async function handleFileUpload(files: FileList | null) {
    if (!files?.length) return
    for (const file of Array.from(files)) {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'txt'
      const content = await file.text()
      const docTitle = file.name.replace(/\.[^.]+$/, '')
      await ingestDocument(docTitle, content, ext)
    }
  }

  async function handleUrlIngest(e: React.FormEvent) {
    e.preventDefault()
    const urlList = urls.split('\n').map(u => u.trim()).filter(Boolean)
    for (const url of urlList) {
      const res = await fetch('/api/internal/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, sourceId, category }),
      })
      const data = await res.json()
      if (!res.ok) { toast.error(data.error); continue }
      setJob({ jobId: data.job_id, documentId: data.document_id, status: 'queued', chunks_total: null, chunks_done: 0 })
      pollJob(data.job_id)
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault()
    await ingestDocument(title, content)
  }

  const tabs = [
    { id: 'upload' as Tab, label: 'Upload File', icon: Upload },
    { id: 'url' as Tab,    label: 'From URL',    icon: Link2 },
    { id: 'api' as Tab,    label: 'Paste Text',  icon: Code2 },
  ]

  if (job) {
    const done = job.status === 'done'
    const failed = job.status === 'failed'
    const progress = job.chunks_total
      ? Math.round((job.chunks_done / job.chunks_total) * 100)
      : 0

    return (
      <div className="bg-white border rounded-xl p-8 text-center space-y-4">
        {done ? (
          <CheckCircle2 className="w-10 h-10 text-green-500 mx-auto" />
        ) : (
          <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-500 rounded-full animate-spin mx-auto" />
        )}

        <div>
          <p className="font-semibold text-gray-900">
            {done ? 'Ingestion complete' : failed ? 'Ingestion failed' : 'Processing…'}
          </p>
          <p className="text-sm text-gray-500 mt-0.5">
            {done
              ? `${job.chunks_done} chunks indexed`
              : `${job.chunks_done}${job.chunks_total ? ` / ${job.chunks_total}` : ''} chunks`}
          </p>
        </div>

        {!done && !failed && job.chunks_total && (
          <div className="w-full bg-gray-100 rounded-full h-2 max-w-xs mx-auto">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {(done || failed) && (
          <button
            onClick={() => setJob(null)}
            className="mt-2 px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50"
          >
            Add another
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="bg-white border rounded-xl overflow-hidden">
      {/* Tabs */}
      <div className="flex border-b">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 -mb-px transition-colors',
              tab === t.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700',
            )}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-6">
        {/* Upload */}
        {tab === 'upload' && (
          <div>
            <div
              className={cn(
                'border-2 border-dashed rounded-xl p-12 text-center cursor-pointer transition-colors',
                dragOver ? 'border-blue-400 bg-blue-50' : 'border-gray-200 hover:border-gray-300',
              )}
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => { e.preventDefault(); setDragOver(false); handleFileUpload(e.dataTransfer.files) }}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="w-8 h-8 text-gray-400 mx-auto mb-3" />
              <p className="text-sm text-gray-600 font-medium">Drop files here or click to upload</p>
              <p className="text-xs text-gray-400 mt-1">Supports .md, .txt, .html, .pdf, .yaml, .json</p>
            </div>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept=".md,.txt,.html,.pdf,.yaml,.json"
              className="hidden"
              onChange={e => handleFileUpload(e.target.files)}
            />
          </div>
        )}

        {/* URL */}
        {tab === 'url' && (
          <form onSubmit={handleUrlIngest} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">URLs (one per line)</label>
              <textarea
                value={urls}
                onChange={e => setUrls(e.target.value)}
                rows={5}
                placeholder="https://docs.example.com/guide&#10;https://docs.example.com/api"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !urls.trim()}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Fetching…' : 'Ingest URLs'}
            </button>
          </form>
        )}

        {/* Manual text */}
        {tab === 'api' && (
          <form onSubmit={handleManualSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Document title</label>
              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                required
                placeholder="My Document Title"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Content (Markdown)</label>
              <textarea
                value={content}
                onChange={e => setContent(e.target.value)}
                required
                rows={10}
                placeholder="# Title&#10;&#10;Your document content in markdown..."
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !title || !content}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Ingesting…' : 'Ingest document'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
