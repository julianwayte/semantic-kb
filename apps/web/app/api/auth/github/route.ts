/**
 * GET /api/auth/github
 * Initiates GitHub OAuth flow. Redirects to GitHub's authorization page.
 * Only available when user is logged in.
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getOAuthUrl } from '@/lib/github'

export async function GET(req: NextRequest) {
  const user = await requireServerUser()

  if (!process.env.GITHUB_CLIENT_ID) {
    return NextResponse.json({ error: 'GitHub OAuth not configured' }, { status: 501 })
  }

  // Encode orgId in state for CSRF protection and to identify the org on callback
  const state = Buffer.from(JSON.stringify({ orgId: user.orgId })).toString('base64url')

  const redirectUrl = getOAuthUrl(state)
  return NextResponse.redirect(redirectUrl)
}
