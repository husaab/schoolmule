// services/types/billing.d.ts
// A school's plan with SchoolMule: /api/billing, the session's `schoolBilling`,
// and what Observe → Schools shows of it. (Families paying a school is
// payments.d.ts, and has nothing to do with this.)

/**
 * trial: free, not over yet. grace: the trial is over, a week to choose a plan.
 * read_only: nothing can be changed until there is a plan. past_due: a payment
 * failed less than a week ago. exempt: a school that never pays here. active: it
 * has a plan, also one chosen in the free trial that isn't charged yet.
 */
export type BillingState = 'exempt' | 'trial' | 'grace' | 'read_only' | 'active' | 'past_due'
export type PlanKey = 'small' | 'medium' | 'large' | 'custom'
export type BillingInterval = 'month' | 'year'

/** On every session payload. Null when plans are off on this server, or the school never pays here. */
export interface SchoolBilling {
  state: BillingState
  /** Days until `until`, as the server counts them. */
  daysLeft: number | null
  /** When this state ends (ISO): the trial, the week after it, the week to fix a payment, or a cancelled plan. */
  until: string | null
  /** The plan was cancelled, and runs until `until`. Only with `active`. */
  ending?: boolean
  /** The plan was chosen in the free trial, and the card is charged then (ISO). Only with `active`. */
  firstChargeOn?: string | null
  /** When the school becomes read-only if nothing changes, or did (ISO). Can be later than `until`. */
  readOnlyFrom?: string | null
}

/** What Stripe charges for the plan a school has: its own figure, whatever our prices are now. */
export interface ChargedPrice {
  /** Before taxes, and before the discount: with a `discountNote` they pay less than this. */
  amountCents: number
  /** "month" or "year"; one made by hand in Stripe can be "3 months", or null. */
  interval: string | null
  /** The discount, in words ("20% off for 3 months"). */
  discountNote: string | null
}

export interface BillingPlan {
  key: PlanKey
  name: string
  minStudents: number
  /** Null: no upper end. */
  maxStudents: number | null
  /** Null for a plan without a price of its own (custom). */
  monthlyCents: number | null
  annualCents: number | null
}

/** GET /billing where plans are on. */
export interface BillingDetails {
  enabled: true
  state: BillingState
  plan: PlanKey | null
  interval: BillingInterval | null
  trialEndsAt: string | null
  graceEndsAt: string | null
  /** When the school becomes (or became) read-only, if nothing changes. */
  readOnlyFrom: string | null
  /** The renewal, the end of a cancelled plan, or the first charge of one chosen in the free trial. */
  currentPeriodEnd: string | null
  /** With `trial` or `grace` and a plan: cancelled before its first charge, and Stripe hasn't closed it yet. */
  cancelAtPeriodEnd: boolean
  /** Cancelled, and runs to `currentPeriodEnd`. */
  ending?: boolean
  /** The plan was chosen in the free trial, and the card is charged then. */
  firstChargeOn?: string | null
  pastDueSince: string | null
  students: number
  recommendedPlan: PlanKey
  /** More students than the plan covers. Nothing is blocked for it. */
  overPlan: boolean
  /** The monthly price SchoolMule set for this school; null without one. For a new subscription: one it has keeps its price. */
  customMonthlyCents: number | null
  /** Null, or absent on an older server: not known. Show no price then, never one of ours. */
  charged?: ChargedPrice | null
  plans: BillingPlan[]
  taxNote: string | null
}

export type Billing = { enabled: false } | BillingDetails

/** What Observe → Schools knows about one school's plan. */
export interface ObserveSchoolBilling {
  state: BillingState
  /** The plan was chosen in the free trial: nothing is paid until then (ISO). */
  firstChargeOn?: string | null
  plan: PlanKey | null
  interval: BillingInterval | null
  currentPeriodEnd: string | null
  trialEndsAt: string | null
  /** For a new subscription: one it has keeps its price (`charged`). */
  customMonthlyCents: number | null
  charged?: ChargedPrice | null
  exempt: boolean
  students: number
}
