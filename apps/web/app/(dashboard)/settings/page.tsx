import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { SettingsClient } from './client'

export default async function SettingsPage() {
  const user = await requireServerUser()
  const db = getDb()

  const org = await db.selectOne<{
    id: string; name: string; slug: string; plan: string; settings: Record<string, unknown>
  }>(
    'organizations',
    { where: { id: user.orgId } },
  )

  const githubLogin = (org?.settings?.github as Record<string, unknown> | undefined)?.login as string | undefined

  return (
    <SettingsClient
      org={org ? { id: org.id, name: org.name, slug: org.slug, plan: org.plan } : null}
      userEmail={user.email}
      role={user.role}
      githubLogin={githubLogin ?? null}
    />
  )
}
