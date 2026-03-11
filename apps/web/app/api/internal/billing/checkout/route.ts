/**
 * POST /api/internal/billing/checkout
 * Create a Stripe Checkout session to subscribe to a plan.
 * Body: { plan: 'starter' | 'pro' }
 */
import { NextRequest, NextResponse } from 'next/server'
import { requireServerUser } from '@/lib/auth'
import { createCheckoutSession } from '@/lib/stripe'

export async function POST(req: NextRequest) {
  const user = await requireServerUser()
  const { plan } = await req.json()

  if (!['starter', 'pro'].includes(plan)) {
    return NextResponse.json({ error: 'plan must be starter or pro' }, { status: 400 })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

  try {
    const url = await createCheckoutSession({
      orgId: user.orgId,
      plan,
      customerEmail: user.email,
      successUrl: `${appUrl}/settings?billing_success=1`,
      cancelUrl:  `${appUrl}/settings`,
    })
    return NextResponse.json({ url })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Checkout failed'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
