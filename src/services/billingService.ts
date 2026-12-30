// services/billingService.ts
// The school's own plan with SchoolMule. Paying, cards, invoices and cancelling
// happen on Stripe's pages: startCheckout and openPortal answer where to go.
// Always the caller's own school; full admins only.

import apiClient, { isApiError } from './apiClient'
import type { Billing, BillingInterval, PlanKey } from './types/billing'

type Answer<T> = { status?: string; message?: string; data: T } | T
const base = '/billing'

/** The answer itself, whether or not the server wrapped it in `data`. */
const unwrap = <T extends object>(answer: Answer<T>): T => ('data' in answer ? answer.data : answer)

/** `enabled: false` where plans aren't on: the server says so, or (an older one) answers 404. */
export async function getBilling(): Promise<Billing> {
  try {
    const billing = unwrap(await apiClient<Answer<Billing>>(base, { expected: [404] }))
    return billing.enabled ? billing : { enabled: false }
  } catch (err) {
    if (isApiError(err) && err.status === 404) return { enabled: false }
    throw err
  }
}

/**
 * The same, after the server has asked Stripe: for coming back from Stripe's
 * pages, whose news may be on its way or lost. Once in ten seconds for a
 * school; asked sooner, or on an older server, it is what is known now.
 */
export async function askStripeAgain(): Promise<Billing> {
  try {
    return unwrap(await apiClient<Answer<Billing>>(`${base}/refresh`, { method: 'POST', expected: [404, 429] }))
  } catch (err) {
    if (isApiError(err) && (err.status === 404 || err.status === 429)) return getBilling()
    throw err
  }
}

/** The address of Stripe's payment page for this plan. */
export const startCheckout = async (body: { plan: PlanKey; interval: BillingInterval }): Promise<string> =>
  unwrap(await apiClient<Answer<{ url: string }>>(`${base}/checkout`, { method: 'POST', body, expected: [400, 409, 429] })).url

/** The address of Stripe's page for the card, the invoices, another plan and cancelling. */
export const openPortal = async (): Promise<string> =>
  unwrap(await apiClient<Answer<{ url: string }>>(`${base}/portal`, { method: 'POST', expected: [409, 429] })).url
