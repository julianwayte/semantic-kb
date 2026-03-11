import { NextRequest, NextResponse } from 'next/server'
import { signUpWithPassword } from '@/lib/auth/postgres'
import { SESSION_COOKIE } from '@/lib/auth'

export async function POST(req: NextRequest) {
  if ((process.env.DB_PROVIDER ?? 'supabase') !== 'postgres') {
    return NextResponse.json({ error: 'Not available in Supabase mode' }, { status: 404 })
  }

  const { email, password, orgName } = await req.json()
  if (!email || !password || !orgName) {
    return NextResponse.json({ error: 'email, password, orgName required' }, { status: 400 })
  }

  const result = await signUpWithPassword({ email, password, orgName })

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 400 })
  }

  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, result.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
    path: '/',
  })
  return res
}
