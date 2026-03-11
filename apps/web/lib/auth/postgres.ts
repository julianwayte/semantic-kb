/**
 * Auth helpers for DB_PROVIDER=postgres.
 * Uses JWT cookies + bcrypt password verification + a `users` table.
 *
 * Session JWT payload: { sub: userId, email, orgId, role, iat, exp }
 */

import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { getDb } from '@/lib/db'
import type { AuthUser } from './types'

const COOKIE_NAME = 'sdh_session'
const ALGORITHM = 'HS256'

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error('AUTH_SECRET env var is required for DB_PROVIDER=postgres')
  return new TextEncoder().encode(secret)
}

// ─── Token ───────────────────────────────────────────────────────────────────

interface JwtPayload {
  sub: string
  email: string
  orgId: string
  role: string
}

export async function signToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getSecret())
}

export async function verifyToken(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret())
    return payload as unknown as JwtPayload
  } catch {
    return null
  }
}

// ─── Session ─────────────────────────────────────────────────────────────────

export async function getServerUserPostgres(): Promise<AuthUser | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value
  if (!token) return null

  const payload = await verifyToken(token)
  if (!payload) return null

  return {
    id: payload.sub,
    email: payload.email,
    orgId: payload.orgId,
    role: payload.role as AuthUser['role'],
  }
}

export async function createSession(userId: string, res: { cookies: ReturnType<typeof cookies> }) {
  const db = getDb()
  const user = await db.sqlOne<{ id: string; email: string; org_id: string; role: string }>(
    `SELECT u.id, u.email, up.org_id, up.role
     FROM users u
     JOIN user_profiles up ON up.id = u.id
     WHERE u.id = $1`,
    [userId],
  )
  if (!user) throw new Error('User not found')

  const token = await signToken({
    sub: user.id,
    email: user.email,
    orgId: user.org_id,
    role: user.role,
  })

  return token
}

// ─── Password ─────────────────────────────────────────────────────────────────

export async function hashPassword(password: string): Promise<string> {
  const bcrypt = await import('bcryptjs')
  return bcrypt.hash(password, 12)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const bcrypt = await import('bcryptjs')
  return bcrypt.compare(password, hash)
}

// ─── Sign in / out helpers ────────────────────────────────────────────────────

export async function signInWithPassword(
  email: string,
  password: string,
): Promise<{ token: string } | { error: string }> {
  const db = getDb()
  const user = await db.sqlOne<{ id: string; password_hash: string }>(
    `SELECT id, password_hash FROM users WHERE email = $1`,
    [email.toLowerCase().trim()],
  )

  if (!user) return { error: 'Invalid email or password' }

  const valid = await verifyPassword(password, user.password_hash)
  if (!valid) return { error: 'Invalid email or password' }

  const profile = await db.selectOne<{ org_id: string; role: string }>(
    'user_profiles',
    { where: { id: user.id } },
  )
  if (!profile) return { error: 'Account setup incomplete' }

  const token = await signToken({
    sub: user.id,
    email,
    orgId: profile.org_id,
    role: profile.role,
  })

  return { token }
}

export async function signUpWithPassword(opts: {
  email: string
  password: string
  orgName: string
}): Promise<{ token: string; userId: string; orgId: string } | { error: string }> {
  const db = getDb()
  const { email, password, orgName } = opts

  // Check if email already exists
  const existing = await db.selectOne('users', { where: { email: email.toLowerCase().trim() } })
  if (existing) return { error: 'An account with this email already exists' }

  const passwordHash = await hashPassword(password)
  const slug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

  // Check slug uniqueness, append random suffix if taken
  const existingOrg = await db.selectOne('organizations', { where: { slug } })
  const finalSlug = existingOrg ? `${slug}-${Math.random().toString(36).slice(2, 6)}` : slug

  // Create user
  const user = await db.insert<{ id: string; email: string }>(
    'users',
    { email: email.toLowerCase().trim(), password_hash: passwordHash },
  )

  // Create org
  const org = await db.insert<{ id: string }>(
    'organizations',
    { name: orgName, slug: finalSlug },
  )

  // Create profile
  await db.insert('user_profiles', {
    id: user.id,
    org_id: org.id,
    role: 'owner',
  })

  const token = await signToken({
    sub: user.id,
    email: user.email,
    orgId: org.id,
    role: 'owner',
  })

  return { token, userId: user.id, orgId: org.id }
}
