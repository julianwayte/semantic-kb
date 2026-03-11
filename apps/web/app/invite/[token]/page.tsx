/**
 * /invite/[token]
 * Team invite acceptance page. Public (no auth required to land here).
 * If logged in → accept invite (join org) → redirect to dashboard.
 * If not logged in → redirect to login with invite token in URL.
 */
import { getDb } from '@/lib/db'
import { getServerUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const db = getDb()

  const invite = await db.sqlOne<{
    id: string; org_id: string; email: string; role: string
    expires_at: string; accepted_at: string | null; org_name: string
  }>(
    `SELECT ti.id, ti.org_id, ti.email, ti.role, ti.expires_at, ti.accepted_at,
            o.name AS org_name
     FROM team_invites ti
     JOIN organizations o ON o.id = ti.org_id
     WHERE ti.token = $1`,
    [token],
  )

  if (!invite) {
    return <InviteError message="This invite link is invalid or has already been used." />
  }

  if (new Date(invite.expires_at) < new Date()) {
    return <InviteError message="This invite link has expired. Ask your team admin to send a new one." />
  }

  if (invite.accepted_at) {
    return <InviteError message="This invite has already been accepted." />
  }

  // Check if user is logged in
  const user = await getServerUser()

  if (!user) {
    // Redirect to login, carry the token so we can accept after sign-in
    redirect(`/login?invite=${token}`)
  }

  // Accept the invite: add the user to the org
  try {
    // Check if already a member
    const existing = await db.selectOne('user_profiles', { where: { id: user.id, org_id: invite.org_id } })

    if (!existing) {
      await db.insert('user_profiles', {
        id: user.id,
        org_id: invite.org_id,
        role: invite.role,
      })
    }

    await db.update('team_invites', { id: invite.id }, { accepted_at: new Date().toISOString() })
  } catch (err) {
    console.error('[invite/accept]', err)
    return <InviteError message="Failed to accept the invite. Please try again." />
  }

  redirect('/')
}

function InviteError({ message }: { message: string }) {
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border p-8 max-w-md w-full text-center">
        <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <span className="text-red-500 text-xl">✕</span>
        </div>
        <h1 className="text-lg font-semibold text-gray-900 mb-2">Invalid Invite</h1>
        <p className="text-sm text-gray-500 mb-6">{message}</p>
        <Link href="/login" className="text-sm text-blue-600 hover:underline">Go to login →</Link>
      </div>
    </div>
  )
}
