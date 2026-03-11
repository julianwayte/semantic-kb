import { type NextRequest, NextResponse } from 'next/server'

const provider = process.env.DB_PROVIDER ?? 'supabase'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Public API routes and auth API — skip
  if (
    pathname.startsWith('/api/v1') ||
    pathname.startsWith('/api/mcp') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/api/webhooks') ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/invite') ||
    pathname.startsWith('/status')
  ) {
    return NextResponse.next()
  }

  if (provider === 'supabase') {
    // Delegate session refresh to Supabase middleware
    const { updateSession } = await import('@/lib/supabase/middleware')
    return updateSession(request)
  }

  // Postgres mode: validate JWT cookie
  const { SESSION_COOKIE } = await import('@/lib/auth')
  const { verifyToken } = await import('@/lib/auth/postgres')

  const token = request.cookies.get(SESSION_COOKIE)?.value

  if (!token || !(await verifyToken(token))) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
