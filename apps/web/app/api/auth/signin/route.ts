import { NextRequest, NextResponse } from 'next/server'
import { signInWithPassword } from '@/lib/auth/postgres'
import { SESSION_COOKIE } from '@/lib/auth'

export async function POST(req: NextRequest) {
  if ((process.env.DB_PROVIDER ?? 'supabase') !== 'postgres') {
    return NextResponse.json({ error: 'Not available in Supabase mode' }, { status: 404 })
  }

  const { email, password } = await req.json()
  if (!email || !password) {
    return NextResponse.json({ error: 'email and password required' }, { status: 400 })
  }

  const result = await signInWithPassword(email, password)

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 401 })
  }

  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7, // 7 days
    path: '/',
  })
  return res
}
