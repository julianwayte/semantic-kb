/**
 * POST /api/internal/billing/portal
 * Redirect to Stripe Customer Portal to manage subscription.
 */
import { NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { getDb } from '@/lib/db'
import { createPortalSession } from '@/lib/stripe'

export async function POST() {
  const user = await requireServerUser()
  const db = getDb()

  const org = await db.selectOne<{ settings: Record<string, unknown> }>(
    'organizations', { where: { id: user.orgId } }
  )

  const customerId = (org?.settings?.stripe as Record<string, unknown> | undefined)?.customer_id as string | undefined
  if (!customerId) {
    return NextResponse.json({ error: 'No active subscription found' }, { status: 404 })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  try {
    const url = await createPortalSession({ customerId, returnUrl: `${appUrl}/settings` })
    return NextResponse.json({ url })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Portal unavailable'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
