/**
 * Auth helpers for DB_PROVIDER=supabase.
 * Uses Supabase Auth + user_profiles table to resolve AuthUser.
 */

import { createClient } from '@/lib/supabase/server'
import { getDb } from '@/lib/db'
import type { AuthUser } from './types'

export async function getServerUserSupabase(): Promise<AuthUser | null> {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return null

  const profile = await getDb().selectOne<{ org_id: string; role: string }>(
    'user_profiles',
    { where: { id: user.id } },
  )
  if (!profile) return null

  return {
    id: user.id,
    email: user.email ?? '',
    orgId: profile.org_id,
    role: profile.role as AuthUser['role'],
  }
}
