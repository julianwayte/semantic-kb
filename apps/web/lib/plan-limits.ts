/**
 * Plan definitions and limit enforcement.
 * Single source of truth for what each plan can do.
 */

export type OrgPlan = 'free' | 'starter' | 'pro' | 'enterprise'

export interface PlanLimits {
  searchPerDay: number
  askPerDay: number
  ingestPerDay: number
  monthlyTokens: number   // embedding budget
  maxDocuments: number
  maxSources: number
  teamMembers: number
}

export const PLAN_LIMITS: Record<OrgPlan, PlanLimits> = {
  free: {
    searchPerDay:  100,
    askPerDay:     20,
    ingestPerDay:  10,
    monthlyTokens: 100_000,
    maxDocuments:  100,
    maxSources:    3,
    teamMembers:   1,
  },
  starter: {
    searchPerDay:  5_000,
    askPerDay:     500,
    ingestPerDay:  200,
    monthlyTokens: 2_000_000,
    maxDocuments:  5_000,
    maxSources:    20,
    teamMembers:   5,
  },
  pro: {
    searchPerDay:  50_000,
    askPerDay:     5_000,
    ingestPerDay:  2_000,
    monthlyTokens: 20_000_000,
    maxDocuments:  100_000,
    maxSources:    200,
    teamMembers:   25,
  },
  enterprise: {
    searchPerDay:  1e9,
    askPerDay:     1e9,
    ingestPerDay:  1e9,
    monthlyTokens: 1e12,
    maxDocuments:  1e9,
    maxSources:    1e9,
    teamMembers:   1e9,
  },
}

export function getLimits(plan: string): PlanLimits {
  return PLAN_LIMITS[plan as OrgPlan] ?? PLAN_LIMITS.free
}

/** Monthly token budget in USD at $0.13/1M tokens (text-embedding-3-large). */
export function tokenBudgetUsd(plan: string): number {
  const tokens = getLimits(plan).monthlyTokens
  return tokens >= 1e9 ? Infinity : (tokens / 1_000_000) * 0.13
}

/** Human-readable plan name. */
export function planLabel(plan: string): string {
  return { free: 'Free', starter: 'Starter', pro: 'Pro', enterprise: 'Enterprise' }[plan] ?? plan
}
