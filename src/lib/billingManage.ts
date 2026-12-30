// src/lib/billingManage.ts
// What the billing page says about the plan a school has: its card, what is due,
// what another plan would cost, cancelling, its invoices, and why a press came
// to nothing. Pure (billingManage.test.ts).
//
// Web only, like lib/billing: the app shows no prices and no way to pay. Every
// amount here is the server's, as Stripe worked it out. Nothing is added up.

import { CONTACT_EMAIL } from '@/lib/marketing/site'
import { torontoDateKey } from '@/lib/studentAccounts'
import type { BillingDetails, BillingInterval, BillingInvoice, BillingPlan, PaymentCard, PlanKey, PlanPreview } from '@/services/types/billing'
import { dayOf, dayText, hasSubscription, priceIn } from './billing'

/** "$202.27", "$179.00", "-$50.00": an amount as it is on an invoice. */
export const formatAmount = (cents: number): string => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(cents / 100)

export type BillingSection = 'choose' | 'due' | 'plan' | 'card' | 'details' | 'invoices'

/** Which parts of the page a school sees. */
export function billingSections(b: BillingDetails): Record<BillingSection, boolean> {
  const subscribed = hasSubscription(b)
  // Its plan has ended: the invoices are still there to see. Back on its trial, a plan ended before it cost anything.
  const known = subscribed || (b.currentPeriodEnd !== null && b.state !== 'trial' && b.state !== 'grace')
  return {
    choose: !subscribed,
    due: b.can.payNow && b.openInvoice !== null,
    plan: subscribed,
    card: b.can.updateCard,
    details: known && b.can.editDetails,
    invoices: known,
  }
}

// ── The card ───────────────────────────────────────────────────────────────

const BRANDS: Record<string, string> = {
  visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', discover: 'Discover', diners: 'Diners Club', jcb: 'JCB', unionpay: 'UnionPay',
}

/** "Visa ending in 4242", and when it expires: at the end of that month. */
export function cardWords({ brand, last4, expMonth, expYear }: PaymentCard, now: Date): { name: string; expiry: string; expired: boolean } {
  const month = String(expMonth).padStart(2, '0')
  const expired = `${expYear}-${month}` < torontoDateKey(now).slice(0, 7)
  return { name: `${BRANDS[brand] ?? 'Card'} ending in ${last4}`, expiry: `${expired ? 'Expired' : 'Expires'} ${month}/${expYear}`, expired }
}

/** Above Pay now: what is due, and what pressing it does. */
export function dueWords({ openInvoice, paymentMethod }: BillingDetails, now: Date): { title: string; text: string } {
  const title = openInvoice ? `${formatAmount(openInvoice.amountCents)} is due` : 'A payment is due'
  if (!paymentMethod) return { title, text: 'Add a card first, then pay.' }
  const { name, expired } = cardWords(paymentMethod, now)
  return { title, text: expired ? `Your ${name} has expired. Update your card, then pay.` : `Pay now tries your ${name}.` }
}

// ── Another plan ───────────────────────────────────────────────────────────

/** The plans a school can move to: the ones with a price. Its own is there once SchoolMule has set it. */
export const changeOptions = ({ plans }: BillingDetails): BillingPlan[] => plans.filter((p) => p.monthlyCents !== null)

/** Whether this is what the school has now. A new price of its own is a change, with the same name. */
export function isCurrentChoice({ plan, interval, plans, charged }: BillingDetails, key: PlanKey, often: BillingInterval): boolean {
  if (plan !== key || interval !== often) return false
  const own = key === 'custom' ? plans.find((p) => p.key === 'custom') : undefined
  return !own || !charged || priceIn(own, often) === charged.amountCents
}

/** What confirming would cost, in two sentences: today, and after that. */
export function previewWords(p: PlanPreview, { firstChargeOn, charged, taxOn }: Pick<BillingDetails, 'firstChargeOn' | 'charged' | 'taxOn'>, now: Date): { today: string; next: string } {
  const amount = formatAmount(p.nextChargeCents)
  const tax = taxOn ? ', including any tax' : ''
  const day = dayOf(p.nextChargeOn)
  const on = day ? ` on ${dayText(day, now)}` : ''

  const today = p.dueTodayCents > 0
    ? `Today you pay ${formatAmount(p.dueTodayCents)}${p.taxTodayCents > 0 ? `, including ${formatAmount(p.taxTodayCents)} tax` : ''}.`
    : p.creditCents > 0
      ? `You pay nothing today. You have ${formatAmount(p.creditCents)} of credit left, which comes off your next charges.`
      : `You pay nothing today${p.creditUsedCents > 0 ? ': your credit covers it' : ''}.`

  if (firstChargeOn) return { today, next: `Your first charge is ${amount}${on}${tax}.` }
  if (p.creditCents > 0) return { today, next: p.nextChargeCents === 0 ? `It covers your next charge${day ? `, on ${dayText(day, now)}` : ''}.` : `Your next charge is ${amount}${on}, after that credit.` }
  // A discount may be for the next charge and not the ones after it.
  if (charged?.discountNote) return { today, next: `Your next charge is ${amount}${on}${tax}.` }
  return { today, next: `${day ? `From ${dayText(day, now)}` : 'After that'}, ${amount} a ${p.interval}${tax}.` }
}

/** What today's amount is made of; nothing in the free trial. */
export function previewRows(p: PlanPreview): { label: string; amount: string; total?: true }[] {
  if (p.lines.length === 0) return []
  return [
    ...p.lines.map((line) => ({ label: line.description ?? 'Change of plan', amount: formatAmount(line.amountCents) })),
    ...(p.taxTodayCents !== 0 ? [{ label: 'Tax', amount: formatAmount(p.taxTodayCents) }] : []),
    ...(p.creditUsedCents > 0 ? [{ label: 'From your credit', amount: formatAmount(-p.creditUsedCents) }] : []),
    { label: 'Due today', amount: formatAmount(p.dueTodayCents), total: true },
    ...(p.creditCents > 0 ? [{ label: 'Credit left after this', amount: formatAmount(p.creditCents) }] : []),
  ]
}

// ── Cancelling ─────────────────────────────────────────────────────────────

/** What cancelling does, said before it is confirmed. */
export function cancelWords(b: BillingDetails, now: Date): { text: string; points: string[] } {
  const { cancelEnds, currentPeriodEnd, openInvoice, lastDay, trialEndsAt, state, pastDueSince } = b
  const SAFE = 'Nothing is deleted.'
  const trialDay = dayOf(trialEndsAt)
  if (cancelEnds === 'period_end') {
    // A cancelled plan's last day is the day its period ends on (the server's namedDay).
    const end = dayOf(currentPeriodEnd)
    const through = end ? dayText(end, now) : null
    const trialOutlasts = end !== null && trialDay !== null && trialDay > end
    return {
      text: `Your plan is paid through ${through ?? 'the end of its period'}, and everything works as it does now until then.${trialOutlasts ? '' : ' After that SchoolMule is read-only until you choose a plan.'}`,
      points: ['Your card isn’t charged again.', SAFE, `You can change your mind until ${through ?? 'then'}.`],
    }
  }
  if (openInvoice || pastDueSince) {
    const after = state === 'read_only' ? 'SchoolMule stays read-only until you choose a plan.'
      : lastDay ? `SchoolMule works through ${dayText(lastDay, now)}, then becomes read-only until you choose a plan.`
        : 'SchoolMule becomes read-only until you choose a plan.'
    return {
      text: `Your last payment didn’t go through, so your plan ends now. ${after}`,
      points: [openInvoice ? `We stop trying your card for the ${formatAmount(openInvoice.amountCents)} that is due.` : 'We stop trying your card.', SAFE],
    }
  }
  const onTrial = trialDay !== null && trialDay >= torontoDateKey(now)
  return {
    text: `Your plan hasn’t started, so it ends now. ${onTrial ? `Your free trial goes on through ${dayText(trialDay, now)}, and you` : 'You'} can choose another plan at any time.`,
    points: ['Your card isn’t charged.', SAFE],
  }
}

// ── Invoices ───────────────────────────────────────────────────────────────

export interface InvoiceRow {
  date: string
  number: string
  amount: string
  /** What credit had to do with it. */
  note: string | null
  status: string
  tone: 'good' | 'bad' | 'neutral'
  pdfUrl: string | null
  receiptUrl: string | null
}

/** Only an address that is safe to open. */
const secure = (url: string | null): string | null => (url && /^https:\/\/[^/]/i.test(url) ? url : null)

const invoiceDay = (iso: string | null): string => {
  const day = dayOf(iso)
  return day ? new Date(`${day}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' }) : ''
}

export function invoiceRow({ date, number, amountCents, chargedCents, status, pdfUrl, receiptUrl }: BillingInvoice): InvoiceRow {
  const row = { date: invoiceDay(date), number: number ?? '', pdfUrl: secure(pdfUrl), receiptUrl: secure(receiptUrl) }
  // A cheaper plan gave back more than it cost.
  if (amountCents < 0 && status !== 'void') return { ...row, amount: formatAmount(-amountCents), note: 'Comes off your next charges.', status: 'Credit', tone: 'neutral' }
  const byCredit = status === 'paid' && chargedCents < amountCents
  return {
    ...row,
    amount: formatAmount(amountCents),
    note: !byCredit ? null : chargedCents > 0 ? `${formatAmount(chargedCents)} went to your card. Your credit paid the rest.` : 'Your credit paid for it.',
    ...({ paid: { status: 'Paid', tone: 'good' }, unpaid: { status: 'Unpaid', tone: 'bad' }, void: { status: 'Cancelled', tone: 'neutral' } } as const)[status],
  }
}

// ── When a press comes to nothing ──────────────────────────────────────────

export interface BillingFailure {
  text: string
  /** What gets them past it: another card, or the school's address. */
  fix: 'card' | 'details' | null
  /** The page shows something that isn't so any more: read it again. */
  stale: boolean
}

/** What was pressed: opening Stripe's form to pay or for a card, saving that card, and the page's own buttons. */
export type BillingPress = 'pay' | 'card' | 'save-card' | 'pay-now' | 'preview' | 'change' | 'cancel' | 'keep' | 'start-over' | 'details' | 'invoices'

type Refusal = { status: number; code: string | null; message: string; data?: unknown }
// Not the API client's own test: this stays free of it, as lib/billing is.
const isRefusal = (err: unknown): err is Refusal => err instanceof Error && typeof (err as { status?: unknown }).status === 'number'

const UNANSWERED: Record<Exclude<BillingPress, 'pay-now' | 'change'>, string> = {
  pay: "The payment form didn't open, and nothing was charged. Try again in a minute.",
  card: "The form for your card didn't open. Try again in a minute.",
  'save-card': "We couldn't save your new card just now. Try again in a minute.",
  preview: "We couldn't work out what that plan costs. Try again in a minute.",
  cancel: "We couldn't cancel your plan just now. Try again in a minute.",
  keep: "We couldn't keep your plan just now. Try again in a minute.",
  'start-over': "We couldn't clear the cancelled plan. Try again in a minute.",
  details: "We couldn't save your billing details. Try again in a minute.",
  invoices: "Your invoices didn't load. Try again in a minute.",
}

/** The page is behind: what it offered can't be done now. */
const STALE = new Set(['ALREADY_SUBSCRIBED', 'CHANGED', 'NOT_CANCELLED', 'NO_SUBSCRIPTION', 'PAYMENT_DUE', 'PLAN_ENDING', 'SAME_PLAN', 'BILLING_NOT_NEEDED'])
const FIX: Record<string, BillingFailure['fix']> = { CARD_DECLINED: 'card', NO_CARD: 'card', ADDRESS_NEEDED: 'details' }

/** "5 minutes", from the seconds the server says to wait. */
export const minutesText = (seconds: number): string => (seconds <= 60 ? 'a minute' : `${Math.ceil(seconds / 60)} minutes`)

/** What to say when a press came to nothing. `err` is what the API client threw. The server's words, where they say more than ours can. */
export function billingFailure(err: unknown, press: BillingPress): BillingFailure {
  const code = isRefusal(err) ? err.code : null
  const say = (text: string, stale = STALE.has(code ?? '')): BillingFailure => ({ text, fix: FIX[code ?? ''] ?? null, stale })
  // The card is charged by these: without an answer, it may have been.
  const charges = press === 'pay-now' || press === 'change'

  if (!isRefusal(err)) {
    if (charges) return say("We lost the connection, so we can't tell whether that went through. Look at where your plan stands before you try again.", true)
    return say(`We couldn't reach SchoolMule${press === 'pay' ? ', and nothing was charged' : ''}. Check your connection and try again.`)
  }
  switch (code) {
    case 'ALREADY_SUBSCRIBED': return say('Your school already has a plan. You can change it on this page.')
    case 'CHANGED': return say('Something about your plan has just changed. This page shows it now.')
    case 'NOT_CANCELLED': return say('That plan is no longer cancelled, so nothing was changed.')
    case 'BILLING_NOT_NEEDED': return say("Your school doesn't need a plan. There is nothing to pay.")
    case 'CUSTOM_PRICE_NEEDED': return say(`We need to agree on a price for your school first. Email ${CONTACT_EMAIL}.`)
    case 'BILLING_NOT_READY': return say(`${press === 'pay' ? "Paying online isn't ready yet, and nothing was charged." : "This isn't available right now."} Email ${CONTACT_EMAIL}.`)
    case 'TOO_MANY_TRIES': {
      const wait = (err.data as { retryAfterSeconds?: unknown } | null | undefined)?.retryAfterSeconds
      return say(`Too many tries. Try again in ${typeof wait === 'number' ? minutesText(wait) : 'a few minutes'}.`)
    }
  }
  if (err.status < 500 && err.message) return say(err.message)
  if (charges) return say("We didn't hear back in time, so we can't tell whether that went through. Look at where your plan stands before you try again.", true)
  return say(UNANSWERED[press])
}

/** The new amounts to agree to, when they changed between looking and confirming. */
export function newAmounts(err: unknown): PlanPreview | null {
  if (!isRefusal(err) || err.code !== 'PRICE_CHANGED') return null
  return (err.data as { preview?: PlanPreview } | null | undefined)?.preview ?? null
}
