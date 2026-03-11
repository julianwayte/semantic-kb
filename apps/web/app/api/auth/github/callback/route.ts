/**
 * GET /api/auth/github/callback
 * GitHub OAuth callback. Exchanges code for token and stores it on the org.
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { exchangeCodeForToken, getGitHubUser } from '@/lib/github'
import { getDb } from '@/lib/db'

export async function GET(req: NextRequest) {
  const user = await requireServerUser()
  const { searchParams } = new URL(req.url)

  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const error = searchParams.get('error')

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || ''

  if (error) {
    return NextResponse.redirect(`${appUrl}/settings?github_error=${encodeURIComponent(error)}`)
  }

  if (!code || !state) {
    return NextResponse.redirect(`${appUrl}/settings?github_error=missing_params`)
  }

  // Verify state encodes the correct orgId
  try {
    const decoded = JSON.parse(Buffer.from(state, 'base64url').toString())
    if (decoded.orgId !== user.orgId) {
      return NextResponse.redirect(`${appUrl}/settings?github_error=state_mismatch`)
    }
  } catch {
    return NextResponse.redirect(`${appUrl}/settings?github_error=invalid_state`)
  }

  try {
    const token = await exchangeCodeForToken(code)
    const ghUser = await getGitHubUser(token)

    const db = getDb()

    // Load current settings then merge github connection info
    const org = await db.selectOne<{ settings: Record<string, unknown> }>(
      'organizations',
      { where: { id: user.orgId } },
    )
    const currentSettings = org?.settings || {}

    await db.update('organizations', { id: user.orgId }, {
      settings: {
        ...currentSettings,
        github: {
          login: ghUser.login,
          github_user_id: ghUser.id,
          // NOTE: access_token stored in plaintext. In production, encrypt with
          // a KMS-managed key before storing.
          access_token: token,
          connected_at: new Date().toISOString(),
        },
      },
    })

    return NextResponse.redirect(`${appUrl}/settings?github_connected=1`)
  } catch (err) {
    console.error('[github/callback]', err)
    const msg = err instanceof Error ? err.message : 'unknown_error'
    return NextResponse.redirect(`${appUrl}/settings?github_error=${encodeURIComponent(msg)}`)
  }
}
