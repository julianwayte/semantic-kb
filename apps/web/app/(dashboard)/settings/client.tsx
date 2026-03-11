'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Building2, User, CreditCard, Github, Check, Unlink } from 'lucide-react'

interface Org {
  id: string
  name: string
  slug: string
  plan: string
}

export function SettingsClient({
  org,
  userEmail,
  role,
  githubLogin,
}: {
  org: Org | null
  userEmail: string
  role: string
  githubLogin: string | null
}) {
  const [orgName, setOrgName] = useState(org?.name || '')
  const [saving, setSaving] = useState(false)

  async function upgrade(plan: string) {
    const res = await fetch('/api/internal/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan }),
    })
    const data = await res.json()
    if (data.url) window.location.href = data.url
    else toast.error(data.error || 'Checkout failed')
  }

  async function openPortal() {
    const res = await fetch('/api/internal/billing/portal', { method: 'POST' })
    const data = await res.json()
    if (data.url) window.location.href = data.url
    else toast.error(data.error || 'Portal unavailable')
  }

  async function saveOrgName(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const res = await fetch('/api/internal/settings/org', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: orgName }),
    })
    if (res.ok) toast.success('Organization name updated')
    else toast.error('Failed to update')
    setSaving(false)
  }

  async function disconnectGitHub() {
    if (!confirm('Disconnect GitHub? This will not remove sync configs on existing sources.')) return
    const res = await fetch('/api/internal/settings/github', { method: 'DELETE' })
    if (res.ok) {
      toast.success('GitHub disconnected')
      window.location.reload()
    } else {
      toast.error('Failed to disconnect')
    }
  }

  const planBadge: Record<string, string> = {
    free: 'bg-gray-100 text-gray-600',
    starter: 'bg-blue-100 text-blue-700',
    pro: 'bg-purple-100 text-purple-700',
    enterprise: 'bg-amber-100 text-amber-700',
  }

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Settings</h1>

      {/* Account */}
      <section className="bg-white border rounded-xl p-5 mb-5">
        <div className="flex items-center gap-2 mb-4">
          <User className="w-4 h-4 text-gray-500" />
          <h2 className="font-semibold text-gray-900">Account</h2>
        </div>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between py-2 border-b">
            <span className="text-gray-500">Email</span>
            <span className="text-gray-800">{userEmail}</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-gray-500">Role</span>
            <span className="text-gray-800 capitalize">{role}</span>
          </div>
        </div>
      </section>

      {/* Organization */}
      <section className="bg-white border rounded-xl p-5 mb-5">
        <div className="flex items-center gap-2 mb-4">
          <Building2 className="w-4 h-4 text-gray-500" />
          <h2 className="font-semibold text-gray-900">Organization</h2>
        </div>
        <form onSubmit={saveOrgName} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Organization name</label>
            <input
              value={orgName}
              onChange={e => setOrgName(e.target.value)}
              disabled={!['owner', 'admin'].includes(role)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
            <input
              value={org?.slug || ''}
              disabled
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 font-mono text-gray-500"
            />
          </div>
          {['owner', 'admin'].includes(role) && (
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          )}
        </form>
      </section>

      {/* GitHub Integration */}
      <section className="bg-white border rounded-xl p-5 mb-5">
        <div className="flex items-center gap-2 mb-4">
          <Github className="w-4 h-4 text-gray-500" />
          <h2 className="font-semibold text-gray-900">GitHub Integration</h2>
        </div>

        {githubLogin ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded-full font-medium flex items-center gap-1">
                <Check className="w-3 h-3" /> Connected
              </span>
              <span className="text-sm text-gray-700">
                as <strong>@{githubLogin}</strong>
              </span>
            </div>
            <button
              onClick={disconnectGitHub}
              className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-red-500"
            >
              <Unlink className="w-3.5 h-3.5" /> Disconnect
            </button>
          </div>
        ) : (
          <div>
            <p className="text-sm text-gray-500 mb-3">
              Connect GitHub to enable automatic documentation sync from repositories.
              Requires read access to the repos you want to index.
            </p>
            <a
              href="/api/auth/github"
              className="inline-flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800"
            >
              <Github className="w-4 h-4" /> Connect GitHub
            </a>
          </div>
        )}
      </section>

      {/* Plan & Billing */}
      <section className="bg-white border rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <CreditCard className="w-4 h-4 text-gray-500" />
          <h2 className="font-semibold text-gray-900">Plan &amp; Billing</h2>
        </div>
        <div className="flex items-center justify-between mb-4">
          <span className={`text-sm px-3 py-1 rounded-full font-medium ${planBadge[org?.plan || 'free']}`}>
            {(org?.plan || 'free').charAt(0).toUpperCase() + (org?.plan || 'free').slice(1)}
          </span>
          <div className="flex items-center gap-3">
            {org?.plan && org.plan !== 'free' && org.plan !== 'enterprise' && (
              <button
                onClick={openPortal}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Manage billing
              </button>
            )}
          </div>
        </div>

        {(!org?.plan || org.plan === 'free') && (
          <div className="grid grid-cols-2 gap-3">
            {[
              { plan: 'starter', label: 'Starter', price: '$49/mo', features: ['5,000 searches/day', '500 AI answers/day', '5 team members', '5,000 documents'] },
              { plan: 'pro',     label: 'Pro',     price: '$199/mo', features: ['50,000 searches/day', '5,000 AI answers/day', '25 team members', '100,000 documents'] },
            ].map(tier => (
              <div key={tier.plan} className="border rounded-lg p-4">
                <div className="flex justify-between items-start mb-2">
                  <span className="font-semibold text-gray-900">{tier.label}</span>
                  <span className="text-sm font-bold text-gray-700">{tier.price}</span>
                </div>
                <ul className="text-xs text-gray-500 space-y-1 mb-3">
                  {tier.features.map(f => <li key={f}>• {f}</li>)}
                </ul>
                <button
                  onClick={() => upgrade(tier.plan)}
                  className="w-full px-3 py-1.5 bg-blue-600 text-white rounded text-xs font-medium hover:bg-blue-700"
                >
                  Upgrade to {tier.label}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
