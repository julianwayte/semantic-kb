'use client'

import { useState } from 'react'
import { Github, RefreshCw, Settings, Trash2, Check, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'

interface GitHubConfig {
  repo: string
  branch: string
  path_pattern: string
  webhook_secret?: string
  last_synced_at?: string
}

interface GitHubSyncPanelProps {
  sourceId: string
  githubConfig: GitHubConfig | null
  githubConnected: boolean
}

export function GitHubSyncPanel({ sourceId, githubConfig, githubConnected }: GitHubSyncPanelProps) {
  const [config, setConfig] = useState<GitHubConfig>(
    githubConfig ?? { repo: '', branch: 'main', path_pattern: 'docs/**/*.md' },
  )
  const [webhookSecret, setWebhookSecret] = useState<string | null>(null)
  const [showConfig, setShowConfig] = useState(!githubConfig)
  const [syncing, setSyncing] = useState(false)
  const [saving, setSaving] = useState(false)

  async function handleSync() {
    setSyncing(true)
    try {
      const res = await fetch('/api/internal/github/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Sync failed')
      toast.success(
        `Sync complete: ${data.created} created, ${data.updated} updated${data.errors ? `, ${data.errors} errors` : ''}`,
      )
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSyncing(false)
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault()
    if (!config.repo || !config.branch || !config.path_pattern) {
      toast.error('All fields are required')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/internal/github/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId, ...config }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save')
      setWebhookSecret(data.webhook_secret)
      setShowConfig(false)
      toast.success('GitHub sync configured')
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDisconnect() {
    if (!confirm('Remove GitHub sync configuration from this source?')) return
    const res = await fetch(`/api/internal/github/config?sourceId=${sourceId}`, { method: 'DELETE' })
    if (res.ok) {
      toast.success('GitHub sync removed')
      window.location.reload()
    } else {
      toast.error('Failed to remove')
    }
  }

  if (!githubConnected && !githubConfig) {
    return (
      <div className="bg-white border rounded-xl p-5 mt-6">
        <div className="flex items-center gap-2 mb-2">
          <Github className="w-4 h-4 text-gray-500" />
          <h3 className="font-semibold text-gray-900">GitHub Sync</h3>
        </div>
        <p className="text-sm text-gray-500 mb-3">
          Connect GitHub to automatically sync documentation from a repository.
        </p>
        <a
          href="/api/auth/github"
          className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800"
        >
          <Github className="w-4 h-4" /> Connect GitHub
        </a>
      </div>
    )
  }

  return (
    <div className="bg-white border rounded-xl p-5 mt-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Github className="w-4 h-4 text-gray-500" />
          <h3 className="font-semibold text-gray-900">GitHub Sync</h3>
          {githubConfig && (
            <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded-full font-medium flex items-center gap-1">
              <Check className="w-3 h-3" /> Configured
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {githubConfig && (
            <>
              <button
                onClick={() => setShowConfig(v => !v)}
                className="p-1.5 text-gray-400 hover:text-gray-600 rounded"
                title="Edit config"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                onClick={handleDisconnect}
                className="p-1.5 text-gray-400 hover:text-red-500 rounded"
                title="Remove GitHub sync"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                onClick={handleSync}
                disabled={syncing}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing…' : 'Sync Now'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Current config summary */}
      {githubConfig && !showConfig && (
        <div className="text-sm space-y-1.5 mb-2">
          <div className="flex gap-2">
            <span className="text-gray-400 w-24 shrink-0">Repository</span>
            <a
              href={`https://github.com/${githubConfig.repo}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:underline font-mono"
            >
              {githubConfig.repo}
            </a>
          </div>
          <div className="flex gap-2">
            <span className="text-gray-400 w-24 shrink-0">Branch</span>
            <span className="font-mono text-gray-700">{githubConfig.branch}</span>
          </div>
          <div className="flex gap-2">
            <span className="text-gray-400 w-24 shrink-0">Pattern</span>
            <span className="font-mono text-gray-700">{githubConfig.path_pattern}</span>
          </div>
          {githubConfig.last_synced_at && (
            <div className="flex gap-2">
              <span className="text-gray-400 w-24 shrink-0">Last synced</span>
              <span className="text-gray-500">{new Date(githubConfig.last_synced_at).toLocaleString()}</span>
            </div>
          )}
        </div>
      )}

      {/* Webhook secret reveal */}
      {webhookSecret && (
        <div className="mt-3 bg-amber-50 border border-amber-200 rounded-lg p-3">
          <div className="flex items-center gap-1.5 text-amber-700 text-xs font-medium mb-1">
            <AlertCircle className="w-3.5 h-3.5" /> Webhook secret — copy now, it won&apos;t be shown again
          </div>
          <code className="text-xs font-mono text-gray-800 break-all">{webhookSecret}</code>
          <p className="text-xs text-gray-500 mt-1">
            Webhook URL: <code className="font-mono">{window.location.origin}/api/webhooks/github</code>
          </p>
        </div>
      )}

      {/* Config form */}
      {showConfig && (
        <form onSubmit={handleSaveConfig} className="space-y-3 mt-3">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Repository <span className="text-gray-400 font-normal">(owner/repo)</span>
            </label>
            <input
              value={config.repo}
              onChange={e => setConfig(c => ({ ...c, repo: e.target.value }))}
              placeholder="acme/docs"
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">Branch</label>
              <input
                value={config.branch}
                onChange={e => setConfig(c => ({ ...c, branch: e.target.value }))}
                placeholder="main"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Path pattern <span className="text-gray-400 font-normal">(glob)</span>
              </label>
              <input
                value={config.path_pattern}
                onChange={e => setConfig(c => ({ ...c, path_pattern: e.target.value }))}
                placeholder="docs/**/*.md"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save configuration'}
            </button>
            {githubConfig && (
              <button
                type="button"
                onClick={() => setShowConfig(false)}
                className="px-4 py-2 text-gray-600 text-sm hover:text-gray-800"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  )
}
