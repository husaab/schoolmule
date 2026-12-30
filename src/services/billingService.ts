// services/billingService.ts
// The school's own plan with SchoolMule: paying for it and managing it, all on
// our own page. A card is only ever typed into Stripe's form, which is drawn in
// it (startCheckout and openCardForm answer what the form needs). Whatever
// changes something answers the plan as it is afterwards.
// Always the caller's own school; full admins only.

import apiClient, { ApiError, isApiError } from './apiClient'
import type { Billing, BillingAddress, BillingInterval, BillingInvoice, PlanKey, PlanPreview } from './types/billing'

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

export interface AskedStripe {
  billing: Billing
  /** Whether Stripe was asked for this answer. If not, it is what was known already. */
  asked: boolean
  /** Asked too soon: the seconds until it can be asked again. */
  retryAfterSeconds: number | null
}

/**
 * The same, after the server has asked Stripe: for when the payment form is
 * done, whose news may be on its way or lost. Once in ten seconds for a school,
 * whoever asks.
 */
export async function askStripeAgain(): Promise<AskedStripe> {
  try {
    const billing = unwrap(await apiClient<Answer<Billing>>(`${base}/refresh`, { method: 'POST', expected: [404, 429] }))
    // The server answers with what it knows when Stripe doesn't answer it.
    return { billing, asked: !billing.enabled || billing.stripeAnswered, retryAfterSeconds: null }
  } catch (err) {
    if (!isApiError(err) || (err.status !== 404 && err.status !== 429)) throw err
    const wait = (err.data as { retryAfterSeconds?: unknown } | null)?.retryAfterSeconds
    return { billing: await getBilling(), asked: false, retryAfterSeconds: typeof wait === 'number' ? wait : null }
  }
}

/** Said to the person, and nothing to report. */
const REFUSED = [400, 402, 409, 429]
type Choice = { plan: PlanKey; interval: BillingInterval }

const send = async <T extends object>(path: string, method: 'POST' | 'PUT' = 'POST', body?: object): Promise<T> =>
  unwrap(await apiClient<Answer<T>>(`${base}${path}`, { method, ...(body && { body }), expected: REFUSED }))

/** What Stripe's form is opened with. Never logged or kept. */
const formSecret = async (path: string, body?: object): Promise<string> => {
  const { clientSecret } = await send<{ clientSecret?: unknown }>(path, 'POST', body)
  if (typeof clientSecret !== 'string' || !clientSecret) throw new ApiError('', { status: 502, code: 'NO_FORM' })
  return clientSecret
}

/** Stripe's form to pay for this plan. The same press again gives the same form while it is open. */
export const startCheckout = (choice: Choice): Promise<string> => formSecret('/checkout', choice)

/** Stripe's form for the first card of an agreed plan: it takes the card and charges nothing. `saveNewCard` then starts the plan. */
export const openSetUpForm = (): Promise<string> => formSecret('/checkout')

/** Stripe's form for a new card. */
export const openCardForm = (): Promise<string> => formSecret('/payment-method/session')

/** That form is done: charge the new card from now on. Starts an agreed plan that was waiting for one. */
export const saveNewCard = (): Promise<Billing> => send('/payment-method/confirm')

/** Tries the card on file for everything that is due. */
export const payNow = (): Promise<Billing> => send('/pay-now')

/** What another plan would cost. Changes nothing. */
export const previewPlan = (choice: Choice): Promise<PlanPreview> => send('/change-plan/preview', 'POST', choice)

/** Changes the plan for the amounts that were shown; for any other the server refuses, with the new ones. */
export const changePlan = ({ plan, interval, prorationDate, dueTodayCents, nextChargeCents }: PlanPreview): Promise<Billing> =>
  send('/change-plan', 'POST', { plan, interval, prorationDate, dueTodayCents, nextChargeCents })

/** From the end of what is paid for, or at once (`cancelEnds` says which). */
export const cancelPlan = (): Promise<Billing> => send('/cancel')

/** A cancelled plan goes on after all. */
export const keepPlan = (): Promise<Billing> => send('/resume')

/** Ends now a plan that was cancelled in Stripe before its first charge, so that another can be chosen. The trial goes on. */
export const startOver = (): Promise<Billing> => send('/start-over')

/** The newest first. */
export const getInvoices = async (): Promise<BillingInvoice[]> => unwrap(await apiClient<Answer<{ invoices: BillingInvoice[] }>>(`${base}/invoices`, { expected: REFUSED })).invoices

/** Who the receipts go to, and the address the tax goes by (null leaves it as it is). */
export const saveDetails = (details: { name: string; email: string; address: BillingAddress | null }): Promise<Billing> => send('/details', 'PUT', details)
