'use client'

import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { toast } from 'sonner'

interface Estimate {
  word_count: number
  current_chunk_count: number
  estimated_tokens: number
  estimated_cost_usd: number
}

export function ReIngestButton({
  documentId,
  status,
}: {
  documentId: string
  status: string
}) {
  const [loading, setLoading] = useState(false)
  const [estimate, setEstimate] = useState<Estimate | null>(null)
  const [confirming, setConfirming] = useState(false)

  async function fetchEstimate() {
    setLoading(true)
    try {
      const res = await fetch(`/api/internal/reingest/${documentId}`)
      if (!res.ok) throw new Error('Failed to fetch estimate')
      const data = await res.json() as Estimate
      setEstimate(data)
      setConfirming(true)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  async function confirm() {
    setLoading(true)
    setConfirming(false)
    try {
      const res = await fetch(`/api/internal/reingest/${documentId}`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Re-ingestion failed')
      toast.success('Re-ingestion queued — refresh to see updated status')
      setEstimate(null)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  if (status === 'processing') {
    return (
      <span className="text-xs text-gray-400 flex items-center gap-1">
        <RefreshCw className="w-3 h-3 animate-spin" /> Processing…
      </span>
    )
  }

  if (confirming && estimate) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <span className="text-gray-500">
          ~{estimate.estimated_tokens.toLocaleString()} tokens
          · est. <strong>${estimate.estimated_cost_usd.toFixed(4)}</strong>
        </span>
        <button
          onClick={() => setConfirming(false)}
          className="text-gray-400 hover:text-gray-600"
        >
          Cancel
        </button>
        <button
          onClick={confirm}
          disabled={loading}
          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          Confirm Re-ingest
        </button>
      </div>
    )
  }

  return (
    <button
      onClick={fetchEstimate}
      disabled={loading}
      className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-700 disabled:opacity-50"
    >
      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
      Re-ingest
    </button>
  )
}
