import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { ApiKeysClient } from './client'

export default async function ApiKeysPage() {
  const user = await requireServerUser()
  const db = getDb()

  const keys = await db.select<{
    id: string; name: string; key_prefix: string; scopes: string[]
    last_used: string | null; expires_at: string | null; created_at: string
  }>('api_keys', {
    where: { org_id: user.orgId },
    columns: 'id, name, key_prefix, scopes, last_used, expires_at, created_at',
    order: { column: 'created_at', ascending: false },
  })

  return <ApiKeysClient initialKeys={keys} />
}
