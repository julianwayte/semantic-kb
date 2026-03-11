/**
 * Unified auth interface.
 *
 * DB_PROVIDER=supabase  →  Supabase Auth
 * DB_PROVIDER=postgres  →  JWT cookie auth
 *
 * Use these functions everywhere instead of calling Supabase auth directly.
 */

import { redirect } from 'next/navigation'
import type { AuthUser } from './types'

export type { AuthUser } from './types'

const provider = process.env.DB_PROVIDER ?? 'supabase'

/**
 * Returns the current authenticated user, or null if not logged in.
 * Safe to call from Server Components and API routes.
 */
export async function getServerUser(): Promise<AuthUser | null> {
  if (provider === 'postgres') {
    const { getServerUserPostgres } = await import('./postgres')
    return getServerUserPostgres()
  }
  const { getServerUserSupabase } = await import('./supabase')
  return getServerUserSupabase()
}

/**
 * Returns the current user or redirects to /login.
 * Use in Server Components that require authentication.
 */
export async function requireServerUser(): Promise<AuthUser> {
  const user = await getServerUser()
  if (!user) redirect('/login')
  return user
}

/**
 * The name of the session cookie (used by middleware and auth routes).
 */
export const SESSION_COOKIE = 'sdh_session'
