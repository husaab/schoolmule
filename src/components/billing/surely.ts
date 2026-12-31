// Changes whose answer matters. When the answer is lost, the server is asked
// whether it was done, and that is the answer. The same for a form of Stripe's
// that a bank made leave the page: it ended somewhere else, so what came of it
// is looked up, never guessed from a failure.

import { answerWasLost, billingFailure, didNotHappen, happened, mayBeDone, type About, type BillingFailure, type BillingPress, type Done, type LookedUp } from '@/lib/billingManage'
import { saveNewCard } from '@/services/billingService'
import type { Billing, BillingDetails } from '@/services/types/billing'

/** It wasn't done, and we know: thrown in place of an answer that was lost. */
export class NotDone extends Error {
  constructor(readonly failure: BillingFailure) { super(failure.text) }
}

export const failureOf = (err: unknown, press: BillingPress, ownerSet = false): BillingFailure => (err instanceof NotDone ? err.failure : billingFailure(err, press, ownerSet))

/** The page's ways to the server (useBilling). */
export interface Server {
  read: () => Promise<Billing>
  /** Shows the plan as a change leaves it. */
  take: (change: () => Promise<Billing>) => Promise<Billing>
  /** Asks for up to ten seconds until it is so; the last answer, or null for none. */
  lookUntil: (isSo: (b: BillingDetails) => boolean) => Promise<Billing | null>
}

/** Makes the change. `late`: its answer was lost, and it was done. Fails with NotDone when it wasn't, and as it failed when nobody can say. */
export async function surely({ take, lookUntil }: Pick<Server, 'take' | 'lookUntil'>, press: LookedUp, change: () => Promise<Billing>, about?: About): Promise<{ late: boolean }> {
  try {
    await take(change)
    return { late: false }
  } catch (err) {
    if (!mayBeDone(err, press)) throw err
    const now = await lookUntil((b) => happened(press, b, about))
    // Nobody answers at all: then we can't tell, and say so. A refusal was an answer.
    if (!now?.enabled) throw err
    if (happened(press, now, about)) return { late: true }
    throw answerWasLost(err) || press === 'set-up' || press === 'save-card' ? new NotDone(didNotHappen(press, now)) : err
  }
}

/** What came of the form. `wait`: it was for paying for a plan, and the plan is on once Stripe's news is here. */
export type FromTheBank = { wait: true } | { done: Done } | { at: 'set-up' | 'card'; failure: BillingFailure }

/** `paid`: from the form to pay, which for an agreed plan only took its first card. `card`: from the form for a card. */
export async function backFromTheBank(from: 'paid' | 'card', server: Server): Promise<FromTheBank> {
  // One lost answer must not decide it: an agreed plan starts only by what is done here.
  const answer = await server.read().catch(() => server.lookUntil(() => true))
  const now = answer?.enabled ? answer : null
  const agreed = now?.ownerSet === true
  if (from === 'paid' && !agreed) return { wait: true }
  if (from === 'paid' && now && happened('set-up', now)) return { done: { what: 'set-up' } }

  const starts = now?.can.setUpPayment === true
  try {
    await surely(server, starts ? 'set-up' : 'save-card', saveNewCard, { card: now?.stripeAnswered ? now.paymentMethod : undefined })
    return { done: { what: starts ? 'set-up' : 'card' } }
  } catch (err) {
    return { at: starts ? 'set-up' : 'card', failure: failureOf(err, starts ? 'set-up' : 'save-card', agreed) }
  }
}
