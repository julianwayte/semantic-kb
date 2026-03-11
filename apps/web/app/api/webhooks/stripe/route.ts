/**
 * POST /api/webhooks/stripe
 * Receives Stripe webhook events and keeps org plan in sync.
 *
 * Events handled:
 *   checkout.session.completed       → activate subscription, update plan
 *   customer.subscription.updated    → plan change (upgrade/downgrade)
 *   customer.subscription.deleted    → revert to free plan
 */
import { NextRequest, NextResponse } from 'next/server'
import { getStripe, buildPriceMap } from '@/lib/stripe'
import { getDb } from '@/lib/db'
import type Stripe from 'stripe'

export async function POST(req: NextRequest) {
  const sig = req.headers.get('stripe-signature')
  const rawBody = await req.text()
  const secret = process.env.STRIPE_WEBHOOK_SECRET

  if (!secret) {
    return NextResponse.json({ error: 'Stripe webhook not configured' }, { status: 501 })
  }

  let event: Stripe.Event
  try {
    event = getStripe().webhooks.constructEvent(rawBody, sig!, secret)
  } catch (err) {
    console.error('[stripe/webhook] Signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  const db = getDb()
  const priceMap = buildPriceMap()

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        if (session.mode !== 'subscription') break

        const orgId = session.metadata?.org_id
        const plan = session.metadata?.plan
        const customerId = session.customer as string

        if (!orgId || !plan) break

        const org = await db.selectOne<{ settings: Record<string, unknown> }>(
          'organizations', { where: { id: orgId } }
        )

        await db.update('organizations', { id: orgId }, {
          plan,
          settings: {
            ...(org?.settings ?? {}),
            stripe: {
              customer_id:     customerId,
              subscription_id: session.subscription as string,
            },
          },
        })
        break
      }

      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription
        const orgId = sub.metadata?.org_id
        if (!orgId) break

        const priceId = sub.items.data[0]?.price.id
        const plan = priceMap[priceId] ?? 'free'
        const active = ['active', 'trialing'].includes(sub.status)

        await db.update('organizations', { id: orgId }, {
          plan: active ? plan : 'free',
        })
        break
      }

      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription
        const orgId = sub.metadata?.org_id
        if (!orgId) break

        await db.update('organizations', { id: orgId }, { plan: 'free' })
        break
      }
    }
  } catch (err) {
    console.error('[stripe/webhook] Handler error:', err)
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}
