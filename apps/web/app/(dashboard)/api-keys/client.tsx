'use client'

import { useState } from 'react'
import { Plus, Copy, Trash2, Key } from 'lucide-react'
import { toast } from 'sonner'
import { formatDate } from '@/lib/utils'
import type { ApiKeyScope } from '@/lib/types'

interface KeyRow {
  id: string
  name: string
  key_prefix: string
  scopes: string[]
  last_used: string | null
  expires_at: string | null
  created_at: string
}

export function ApiKeysClient({ initialKeys }: { initialKeys: KeyRow[] }) {
  const [keys, setKeys] = useState<KeyRow[]>(initialKeys)
  const [showCreate, setShowCreate] = useState(false)
  const [newKeyName, setNewKeyName] = useState('')
  const [newKeyScopes, setNewKeyScopes] = useState<ApiKeyScope[]>(['search'])
  const [createdKey, setCreatedKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const SCOPES: ApiKeyScope[] = ['search', 'ingest', 'admin']

  function toggleScope(scope: ApiKeyScope) {
    setNewKeyScopes(prev =>
      prev.includes(scope) ? prev.filter(s => s !== scope) : [...prev, scope],
    )
  }

  async function createKey() {
    if (!newKeyName.trim()) return
    setLoading(true)
    const res = await fetch('/api/internal/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newKeyName, scopes: newKeyScopes }),
    })
    const data = await res.json()
    if (!res.ok) {
      toast.error(data.error)
    } else {
      setCreatedKey(data.key)
      setKeys(prev => [data.record, ...prev])
      setNewKeyName('')
      setNewKeyScopes(['search'])
      setShowCreate(false)
    }
    setLoading(false)
  }

  async function revokeKey(id: string, name: string) {
    if (!confirm(`Revoke "${name}"? This cannot be undone.`)) return
    const res = await fetch(`/api/internal/api-keys/${id}`, { method: 'DELETE' })
    if (res.ok) {
      setKeys(prev => prev.filter(k => k.id !== id))
      toast.success('Key revoked')
    } else {
      toast.error('Failed to revoke key')
    }
  }

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">API Keys</h1>
          <p className="text-gray-500 text-sm mt-1">Manage keys for accessing the Semantic KB API</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          <Plus className="w-4 h-4" />
          Create key
        </button>
      </div>

      {/* Newly created key */}
      {createdKey && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-5">
          <p className="text-sm font-medium text-green-800 mb-2">Key created — copy it now, it won&apos;t be shown again</p>
          <div className="flex items-center gap-2 font-mono text-sm bg-white border border-green-200 rounded-lg px-3 py-2">
            <span className="flex-1 truncate">{createdKey}</span>
            <button
              onClick={() => { navigator.clipboard.writeText(createdKey); toast.success('Copied!') }}
              className="text-gray-400 hover:text-gray-600"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          <button onClick={() => setCreatedKey(null)} className="text-xs text-green-600 mt-2 hover:underline">
            I&apos;ve copied it
          </button>
        </div>
      )}

      {/* Create form */}
      {showCreate && (
        <div className="bg-white border rounded-xl p-5 mb-5">
          <h3 className="font-semibold text-gray-900 mb-4">New API Key</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Key name</label>
              <input
                value={newKeyName}
                onChange={e => setNewKeyName(e.target.value)}
                placeholder="Production search key"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Scopes</label>
              <div className="flex gap-2">
                {SCOPES.map(scope => (
                  <button
                    key={scope}
                    onClick={() => toggleScope(scope)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      newKeyScopes.includes(scope)
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {scope}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-1.5">
                search = query API • ingest = upload documents • admin = analytics
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 border border-gray-200 text-gray-700 rounded-lg text-sm hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={createKey}
                disabled={loading || !newKeyName.trim()}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                {loading ? 'Creating…' : 'Create key'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keys list */}
      {!keys.length ? (
        <div className="bg-white border rounded-xl p-12 text-center">
          <Key className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="font-medium text-gray-700">No API keys yet</p>
          <p className="text-sm text-gray-400">Create a key to start using the API</p>
        </div>
      ) : (
        <div className="bg-white border rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b bg-gray-50">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Name</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Prefix</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Scopes</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Last used</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Created</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {keys.map(k => (
                <tr key={k.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-800">{k.name}</td>
                  <td className="px-4 py-3 font-mono text-gray-500 text-xs">{k.key_prefix}…</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1 flex-wrap">
                      {k.scopes.map(s => (
                        <span key={s} className="text-xs px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded">
                          {s}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{k.last_used ? formatDate(k.last_used) : '—'}</td>
                  <td className="px-4 py-3 text-gray-500">{formatDate(k.created_at)}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => revokeKey(k.id, k.name)}
                      className="p-1.5 hover:bg-red-50 rounded-lg group"
                    >
                      <Trash2 className="w-4 h-4 text-gray-300 group-hover:text-red-500" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
