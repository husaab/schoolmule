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

/**
 * On every session payload. Null when plans are off on this server, or the
 * school never pays here. The optional ones are missing from a session that was
 * stored by an older page, until it is read again.
 */
export interface SchoolBilling {
  state: BillingState
  /** Days to `lastDay`, as the server counts them. */
  daysLeft: number | null
  /** The last millisecond of `lastDay` (ISO). To name a day to a person, use `lastDay`. */
  until: string | null
  /** The last day of this state at the school ("2027-01-06"), all of which it works: the trial, the week after it, the week to fix a payment, or a plan that is ending. */
  lastDay?: string | null
  /** The plan was cancelled, and runs through `lastDay`. Only with `active`. */
  ending?: boolean
  /** The plan was chosen in the free trial, and the card is charged then (ISO). Only with `active`. */
  firstChargeOn?: string | null
  /** The midnight the school becomes read-only if nothing changes, or did (ISO): after its last working day. Not a deadline to tell anybody. */
  readOnlyFrom?: string | null
  /** A plan chosen in the free trial was cancelled before its first charge, and Stripe still has it. No other can be chosen before starting over. */
  cancelledBeforeStart?: boolean
  /** The day another plan can be chosen without starting over. */
  chooseAgainFrom?: string | null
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
  /** Null: not known. Show no price then, never one of ours. */
  charged: ChargedPrice | null
  /** As in SchoolBilling. */
  until: string | null
  lastDay: string | null
  daysLeft: number | null
  readOnlyFrom: string | null
  ending: boolean
  firstChargeOn: string | null
  cancelledBeforeStart: boolean
  chooseAgainFrom: string | null
  /** The last millisecond of the last day of each. */
  trialEndsAt: string | null
  graceEndsAt: string | null
  /** The renewal, by Stripe's clock. It moves on when an invoice is sent, paid or not. */
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
  pastDueSince: string | null
  students: number
  recommendedPlan: PlanKey
  /** More students than the plan covers. Nothing is blocked for it. */
  overPlan: boolean
  /** The monthly price SchoolMule set for this school; null without one. For a new subscription: one it has keeps its price. */
  customMonthlyCents: number | null
  plans: BillingPlan[]
  taxNote: string | null
}

export type Billing = { enabled: false } | BillingDetails

/** What Observe → Schools knows about one school's plan. */
export interface ObserveSchoolBilling {
  state: BillingState
  /** As in SchoolBilling. With `active`: the plan was cancelled. */
  lastDay: string | null
  readOnlyFrom: string | null
  /** The plan was chosen in the free trial: nothing is paid until then (ISO). */
  firstChargeOn: string | null
  plan: PlanKey | null
  interval: BillingInterval | null
  charged: ChargedPrice | null
  /** Whether any payment of this school's ever went through. */
  everPaid: boolean
  /** The end of the last period that was paid for (ISO); null when none was. */
  paidTo: string | null
  /** Stripe's own period, paid or not: never "paid to". */
  currentPeriodEnd: string | null
  trialEndsAt: string | null
  /** For a new subscription: one it has keeps its price (`charged`). */
  customMonthlyCents: number | null
  exempt: boolean
  students: number
}
