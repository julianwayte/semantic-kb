/**
 * Stripe client and helpers for subscription billing.
 *
 * Setup:
 * 1. Create a Stripe account at https://stripe.com
 * 2. Create two recurring products: Starter and Pro
 * 3. Copy the price IDs into env vars (see .env.example)
 * 4. Set up a webhook at Stripe dashboard → Developers → Webhooks
 *    URL: https://your-app.com/api/webhooks/stripe
 *    Events: checkout.session.completed, customer.subscription.updated,
 *            customer.subscription.deleted
 */
import Stripe from 'stripe'

// Lazily initialized so the app doesn't crash if STRIPE_SECRET_KEY is not set
let _stripe: Stripe | null = null

export function getStripe(): Stripe {
  if (!_stripe) {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error('STRIPE_SECRET_KEY is not configured')
    }
    _stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: '2024-06-20',
    })
  }
  return _stripe
}

export const PLAN_PRICES: Record<string, string | undefined> = {
  starter: process.env.STRIPE_PRICE_STARTER,
  pro:     process.env.STRIPE_PRICE_PRO,
}

export async function createCheckoutSession(opts: {
  orgId: string
  plan: 'starter' | 'pro'
  customerEmail: string
  successUrl: string
  cancelUrl: string
}): Promise<string> {
  const priceId = PLAN_PRICES[opts.plan]
  if (!priceId) throw new Error(`No Stripe price configured for plan "${opts.plan}". Set STRIPE_PRICE_${opts.plan.toUpperCase()}.`)

  const session = await getStripe().checkout.sessions.create({
    mode: 'subscription',
    payment_method_types: ['card'],
    customer_email: opts.customerEmail,
    line_items: [{ price: priceId, quantity: 1 }],
    metadata: { org_id: opts.orgId, plan: opts.plan },
    subscription_data: { metadata: { org_id: opts.orgId, plan: opts.plan } },
    success_url: opts.successUrl,
    cancel_url:  opts.cancelUrl,
  })

  return session.url!
}

export async function createPortalSession(opts: {
  customerId: string
  returnUrl: string
}): Promise<string> {
  const session = await getStripe().billingPortal.sessions.create({
    customer:   opts.customerId,
    return_url: opts.returnUrl,
  })
  return session.url
}

/** Map Stripe subscription status to our plan name. */
export function planFromSubscription(
  sub: Stripe.Subscription,
  priceToplan: Record<string, string>,
): string {
  const priceId = sub.items.data[0]?.price.id
  return priceToplan[priceId] ?? 'free'
}

/** Build a reverse map from price ID → plan name for use in webhooks. */
export function buildPriceMap(): Record<string, string> {
  const map: Record<string, string> = {}
  for (const [plan, priceId] of Object.entries(PLAN_PRICES)) {
    if (priceId) map[priceId] = plan
  }
  return map
}
