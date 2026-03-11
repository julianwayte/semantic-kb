'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Users, Mail, Copy, Trash2, UserCog } from 'lucide-react'
import { formatDate } from '@/lib/utils'

interface Member { id: string; email: string; role: string; created_at: string }
interface Invite  { id: string; email: string; role: string; expires_at: string; created_at: string }

const ROLE_BADGE: Record<string, string> = {
  owner:  'bg-amber-100 text-amber-700',
  admin:  'bg-purple-100 text-purple-700',
  member: 'bg-blue-100 text-blue-700',
  viewer: 'bg-gray-100 text-gray-500',
}

export function TeamClient({
  members: initialMembers,
  invites: initialInvites,
  currentUserId,
  currentRole,
  plan,
  memberLimit,
}: {
  members: Member[]
  invites: Invite[]
  currentUserId: string
  currentRole: string
  plan: string
  memberLimit: number
}) {
  const [members, setMembers] = useState(initialMembers)
  const [invites, setInvites] = useState(initialInvites)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('member')
  const [inviting, setInviting] = useState(false)
  const [newInviteUrl, setNewInviteUrl] = useState<string | null>(null)

  const canManage = ['owner', 'admin'].includes(currentRole)
  const atLimit = members.length >= memberLimit

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault()
    if (!inviteEmail.trim()) return
    setInviting(true)
    try {
      const res = await fetch('/api/internal/team/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setNewInviteUrl(data.invite_url)
      setInviteEmail('')
      // Add to invites list
      setInvites(prev => [{ id: Date.now().toString(), email: inviteEmail, role: inviteRole, expires_at: '', created_at: new Date().toISOString() }, ...prev])
      toast.success('Invite link created')
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setInviting(false)
    }
  }

  async function revokeInvite(id: string) {
    const res = await fetch(`/api/internal/team/invites?id=${id}`, { method: 'DELETE' })
    if (res.ok) {
      setInvites(prev => prev.filter(i => i.id !== id))
      toast.success('Invite revoked')
    } else {
      toast.error('Failed to revoke')
    }
  }

  async function removeMember(id: string) {
    if (!confirm('Remove this team member?')) return
    const res = await fetch(`/api/internal/team/members?id=${id}`, { method: 'DELETE' })
    if (res.ok) {
      setMembers(prev => prev.filter(m => m.id !== id))
      toast.success('Member removed')
    } else {
      const data = await res.json()
      toast.error(data.error || 'Failed to remove member')
    }
  }

  async function changeRole(memberId: string, role: string) {
    const res = await fetch('/api/internal/team/members', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberId, role }),
    })
    if (res.ok) {
      setMembers(prev => prev.map(m => m.id === memberId ? { ...m, role } : m))
      toast.success('Role updated')
    } else {
      const data = await res.json()
      toast.error(data.error || 'Failed to update role')
    }
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Team</h1>
          <p className="text-gray-500 text-sm mt-1">
            {members.length} of {memberLimit >= 1e8 ? '∞' : memberLimit} members · {plan} plan
          </p>
        </div>
      </div>

      {/* Invite form */}
      {canManage && (
        <section className="bg-white border rounded-xl p-5 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Mail className="w-4 h-4 text-gray-500" />
            <h2 className="font-semibold text-gray-900">Invite a member</h2>
          </div>

          {atLimit ? (
            <p className="text-sm text-amber-600">
              You&apos;ve reached the member limit for the {plan} plan.{' '}
              <a href="/settings" className="underline">Upgrade</a> to add more.
            </p>
          ) : (
            <form onSubmit={sendInvite} className="flex gap-2">
              <input
                type="email"
                value={inviteEmail}
                onChange={e => setInviteEmail(e.target.value)}
                placeholder="colleague@company.com"
                className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <select
                value={inviteRole}
                onChange={e => setInviteRole(e.target.value)}
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="submit"
                disabled={inviting || !inviteEmail.trim()}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                {inviting ? 'Creating…' : 'Create invite'}
              </button>
            </form>
          )}

          {newInviteUrl && (
            <div className="mt-3 flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
              <code className="text-xs text-blue-800 flex-1 truncate">{newInviteUrl}</code>
              <button
                onClick={() => { navigator.clipboard.writeText(newInviteUrl); toast.success('Copied!') }}
                className="text-blue-600 hover:text-blue-800 shrink-0"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Members */}
      <section className="bg-white border rounded-xl p-5 mb-6">
        <div className="flex items-center gap-2 mb-4">
          <Users className="w-4 h-4 text-gray-500" />
          <h2 className="font-semibold text-gray-900">Members</h2>
        </div>
        <div className="divide-y">
          {members.map(m => (
            <div key={m.id} className="flex items-center justify-between py-3">
              <div>
                <p className="text-sm font-medium text-gray-800">{m.email}</p>
                <p className="text-xs text-gray-400">Joined {formatDate(m.created_at)}</p>
              </div>
              <div className="flex items-center gap-2">
                {canManage && m.id !== currentUserId && m.role !== 'owner' ? (
                  <select
                    value={m.role}
                    onChange={e => changeRole(m.id, e.target.value)}
                    className="text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none"
                  >
                    <option value="admin">Admin</option>
                    <option value="member">Member</option>
                    <option value="viewer">Viewer</option>
                  </select>
                ) : (
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ROLE_BADGE[m.role] ?? ROLE_BADGE.member}`}>
                    {m.role}
                  </span>
                )}
                {canManage && m.id !== currentUserId && m.role !== 'owner' && (
                  <button onClick={() => removeMember(m.id)} className="text-gray-300 hover:text-red-400 p-1">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pending invites */}
      {invites.length > 0 && (
        <section className="bg-white border rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <UserCog className="w-4 h-4 text-gray-500" />
            <h2 className="font-semibold text-gray-900">Pending invites</h2>
          </div>
          <div className="divide-y">
            {invites.map(inv => (
              <div key={inv.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm text-gray-700">{inv.email}</p>
                  <p className="text-xs text-gray-400">
                    {inv.role} · invited {formatDate(inv.created_at)}
                  </p>
                </div>
                {canManage && (
                  <button onClick={() => revokeInvite(inv.id)} className="text-gray-300 hover:text-red-400 p-1">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
