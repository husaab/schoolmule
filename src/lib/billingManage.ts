// src/lib/billingManage.ts
// What the billing page says about the plan a school has: its card, what is due,
// what another plan would cost, cancelling, its invoices, and why a press came
// to nothing. Pure (billingManage.test.ts).
//
// Web only, like lib/billing: the app shows no prices and no way to pay. Every
// amount here is the server's, as Stripe worked it out. Nothing is added up.

import { CONTACT_EMAIL } from '@/lib/marketing/site'
import { torontoDateKey } from '@/lib/studentAccounts'
import type { Billing, BillingDetails, BillingInterval, BillingInvoice, PaymentCard, PlanKey, PlanPreview } from '@/services/types/billing'
import { PLAN_NAMES, chargedPrice, dayOf, dayText, hasSubscription, planIsOn, planPrice, planRange, priceIn } from './billing'

/** "$202.27", "$179.00", "-$50.00": an amount as it is on an invoice. */
export const formatAmount = (cents: number): string => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(cents / 100)

export type BillingSection = 'choose' | 'setUp' | 'due' | 'plan' | 'card' | 'details' | 'invoices'

/** Which parts of the page a school sees. Invoices `if-any`: it may have paid once, and only the list itself says. */
export function billingSections(b: BillingDetails): Record<Exclude<BillingSection, 'invoices'>, boolean> & { invoices: 'always' | 'if-any' | 'no' } {
  // An agreed plan has no plans to choose from: it is set up with a card, and set up again if Stripe gave up on one.
  const setUp = b.can.setUpPayment
  const subscribed = b.ownerSet ? !setUp : hasSubscription(b)
  const onTrial = b.state === 'trial' || b.state === 'grace'
  return {
    choose: !subscribed && !b.ownerSet,
    setUp,
    due: b.can.payNow && b.openInvoice !== null,
    plan: subscribed,
    card: b.can.updateCard,
    details: b.can.editDetails && (subscribed || b.ownerSet || (b.currentPeriodEnd !== null && !onTrial)),
    // Stripe knows the school once it has opened the payment form.
    invoices: subscribed ? 'always' : b.can.editDetails ? 'if-any' : 'no',
  }
}

// ── What came of a press ───────────────────────────────────────────────────

/** Something that was done on the page. `late`: its answer was lost, and it was looked up. */
export type Done =
  | { what: 'started' | 'set-up' | 'cancelled' | 'kept' | 'card' | 'details' }
  | { what: 'settled'; late?: boolean }
  | { what: 'changed'; plan: PlanKey; interval: BillingInterval; chargedCents: number }

/** The plan is on, and nobody has cancelled it since. */
const goesOn = (b: BillingDetails): boolean => planIsOn(b) && !b.ending && !b.cancelledBeforeStart

/**
 * What to say of it, and where; null once it isn't so any more. The page is read
 * again and again, and somebody else at the school can cancel in between.
 */
export function doneWords(done: Done, b: BillingDetails): { at: 'top' | BillingSection; text: string; payNow: boolean } | null {
  const show = billingSections(b)
  const at = (section: 'plan' | 'card' | 'details', text: string, payNow = false) => ({ at: show[section] ? section : ('top' as const), text, payNow })
  switch (done.what) {
    case 'started':
      return goesOn(b) ? { at: 'top', text: b.firstChargeOn ? 'Thanks. Your plan is set.' : 'Thanks. Your plan is active.', payNow: false } : null
    case 'set-up':
      return goesOn(b) ? { at: 'top', text: 'Thanks. Payment is set up.', payNow: false } : null
    case 'settled':
      return goesOn(b) && !b.openInvoice ? { at: 'top', text: done.late ? 'That payment went through.' : 'Thanks. Your payment went through.', payNow: false } : null
    case 'card':
      // A new card pays nothing by itself.
      return b.openInvoice
        ? at('card', `Your new card is saved. ${formatAmount(b.openInvoice.amountCents)} is still due.`, b.can.payNow)
        : at('card', 'Your new card is saved.')
    case 'changed':
      return b.plan === done.plan && b.interval === done.interval
        ? at('plan', `Your plan is changed.${done.chargedCents > 0 ? ` ${formatAmount(done.chargedCents)} was charged to your card.` : ''}`) : null
    case 'cancelled':
      return happened('cancel', b) ? at('plan', 'Your plan is cancelled.') : null
    case 'kept':
      return goesOn(b) ? at('plan', 'Your plan goes on.') : null
    case 'details':
      return at('details', 'Your billing details are saved.')
  }
}

/**
 * While the form's news is waited for. Nothing is paid today in the free trial
 * (or it isn't known yet), and for an agreed plan, or with a new card, the form
 * only took a card.
 */
export function confirmingWords(b: Billing | null, form: 'paid' | 'card' = 'paid'): { title: string; unconfirmed: string } {
  const now = b?.enabled ? b : null
  const wait = 'We haven’t had confirmation yet. If you finished the form, this page will update in a minute.'
  if (form === 'card' || now?.ownerSet) return { title: 'Your card is being confirmed. This page will update.', unconfirmed: `${wait} Otherwise add your card below.` }
  return now && now.state !== 'trial'
    ? { title: 'Your payment is being confirmed. This page will update.', unconfirmed: 'We haven’t had confirmation of a payment. If you paid, this page will update in a minute. Otherwise choose a plan below.' }
    : { title: 'Your plan is being confirmed. This page will update.', unconfirmed: `${wait} Otherwise choose a plan below.` }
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

/** Whether this is what the school has now, for what it is charged now. The same plan at a new price is a change. */
export function isCurrentChoice({ plan, interval, plans, charged }: BillingDetails, key: PlanKey, often: BillingInterval): boolean {
  if (plan !== key || interval !== often) return false
  const offered = plans.find((p) => p.key === key)
  return !charged || !offered || priceIn(offered, often) === charged.amountCents
}

export interface ChangeRow {
  key: PlanKey
  name: string
  about: string
  /** Null: not known, so none is shown. */
  price: string | null
  note: string | null
}

/** The plans a school can move to: the ones with a price (its own is there once SchoolMule has set it). What it has now shows what it is charged, never our list. */
export const changeRows = (b: BillingDetails, often: BillingInterval): ChangeRow[] =>
  b.plans.filter((p) => p.monthlyCents !== null).map((p) => {
    const now = chargedPrice(b.charged)
    const isNow = isCurrentChoice(b, p.key, often)
    return {
      key: p.key,
      name: p.key === 'custom' ? PLAN_NAMES.custom : p.name,
      about: p.key === 'custom' ? 'The price we agreed on with your school' : planRange(p),
      price: isNow ? now : planPrice(p, often),
      note: isNow ? 'Your plan now' : p.key === b.plan && often === b.interval && now ? `You pay ${now} now` : null,
    }
  })

/** What confirming would cost, in two sentences: today, and after that. */
export function previewWords(p: PlanPreview, { firstChargeOn, charged, taxOn }: Pick<BillingDetails, 'firstChargeOn' | 'charged' | 'taxOn'>, now: Date): { today: string; next: string } {
  const amount = formatAmount(p.nextChargeCents)
  const tax = taxOn ? ', including any tax' : ''
  const day = dayOf(p.nextChargeOn)
  const on = day ? ` on ${dayText(day, now)}` : ''

  const today = p.dueTodayCents > 0
    ? `Today you pay ${formatAmount(p.dueTodayCents)}${p.taxTodayCents > 0 ? `, including ${formatAmount(p.taxTodayCents)} tax` : ''}.`
    : p.creditCents > 0
      ? `Nothing is due today. You have ${formatAmount(p.creditCents)} of credit left, which comes off your next charges.`
      : `Nothing is due today${p.creditUsedCents > 0 ? ': your credit covers it' : ''}.`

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
    ...(p.taxTodayCents !== 0 ? [{ label: p.leavesCredit ? 'Tax given back' : 'Tax', amount: formatAmount(p.taxTodayCents) }] : []),
    ...(p.creditUsedCents > 0 ? [{ label: 'From your credit', amount: formatAmount(-p.creditUsedCents) }] : []),
    { label: 'Due today', amount: formatAmount(p.dueTodayCents), total: true },
    ...(p.creditCents > 0 ? [{ label: p.leavesCredit ? 'Kept as credit' : 'Credit left after this', amount: formatAmount(p.creditCents) }] : []),
  ]
}

// ── Cancelling ─────────────────────────────────────────────────────────────

/**
 * What cancelling does, said before it is confirmed. The last day is the
 * server's (`cancelWouldEndOn`) or isn't named: worked out here from the renewal
 * it would be wrong for the hour in which a renewal is being charged.
 */
export function cancelWords(b: BillingDetails, now: Date): { text: string; points: string[] } {
  const { cancelEnds, cancelWouldEndOn: end, chargePending, openInvoice, lastDay, trialEndsAt, state, pastDueSince } = b
  const SAFE = 'Nothing is deleted.'
  const trialDay = dayOf(trialEndsAt)
  // Stripe isn't answering the server.
  if (cancelEnds === null) return { text: 'We can’t say just now when your plan would end. Try again in a minute.', points: [SAFE] }
  if (cancelEnds === 'period_end') {
    const day = end ? dayText(end, now) : null
    const after = end && trialDay !== null && trialDay > end ? '' : ' After that SchoolMule is read-only until you choose a plan.'
    return {
      text: `Your plan runs ${day ? `through ${day}` : 'to the end of the time already paid for'}, and everything works as it does now until then.${after}`,
      points: [
        ...(chargePending ? ['A payment for the next period is being taken now; cancelling stops the ones after it.'] : []),
        'Nothing more is charged after that.', SAFE, `You can change your mind until ${day ?? 'then'}.`,
      ],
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
export type BillingPress = 'pay' | 'set-up' | 'card' | 'save-card' | 'pay-now' | 'preview' | 'change' | 'cancel' | 'keep' | 'start-over' | 'details' | 'invoices'

type Refusal = { status: number; code: string | null; message: string; data?: unknown }
// Not the API client's own test: this stays free of it, as lib/billing is.
const isRefusal = (err: unknown): err is Refusal => err instanceof Error && typeof (err as { status?: unknown }).status === 'number'

/** Presses whose answer matters: without it, the card may have been charged or the plan changed. */
const LOOKED_UP = ['set-up', 'save-card', 'pay-now', 'change', 'cancel', 'keep', 'start-over'] as const
export type LookedUp = (typeof LOOKED_UP)[number]

const UNANSWERED: Record<Exclude<BillingPress, LookedUp>, string> = {
  pay: "The payment form didn't open, and nothing was charged. Try again in a minute.",
  card: "The form for your card didn't open. Try again in a minute.",
  preview: "We couldn't work out what that plan costs. Try again in a minute.",
  details: "We couldn't save your billing details. Try again in a minute.",
  invoices: "Your invoices didn't load. Try again in a minute.",
}

/** The page is behind: what it offered can't be done now. */
const STALE = new Set(['ALREADY_SUBSCRIBED', 'CHANGED', 'NOT_CANCELLED', 'NO_SUBSCRIPTION', 'PAYMENT_DUE', 'PLAN_ENDING', 'SAME_PLAN', 'BILLING_NOT_NEEDED'])
const FIX: Record<string, BillingFailure['fix']> = { CARD_DECLINED: 'card', NO_CARD: 'card', ADDRESS_NEEDED: 'details' }

/** What the server says to schools that choose their plan, for one whose plan was agreed: it has nothing to choose, change or cancel. */
const TALK = 'Your plan was agreed with SchoolMule. To change or stop it, talk to us.'
const AGREED: Record<string, string> = {
  ALREADY_SUBSCRIBED: "Your school's payment is already set up.",
  NO_SUBSCRIPTION: "Your school's plan isn't active right now. Talk to us.",
  NO_CUSTOMER: 'There are no billing details yet. Add a card first.',
  BAD_INPUT: "That didn't work. Reload this page and try again.",
  CUSTOM_PRICE_NEEDED: TALK, PLAN_ENDING: TALK, SAME_PLAN: TALK, PAYMENT_DUE: TALK, NOT_CANCELLED: TALK, PRICE_CHANGED: TALK,
}

/** "5 minutes", from the seconds the server says to wait. */
export const minutesText = (seconds: number): string => (seconds <= 60 ? 'a minute' : `${Math.ceil(seconds / 60)} minutes`)

/** What to say when a press came to nothing. `err` is what the API client threw. The server's words, where they say more than ours can. `ownerSet`: the school's plan was agreed with SchoolMule. */
export function billingFailure(err: unknown, press: BillingPress, ownerSet = false): BillingFailure {
  const code = isRefusal(err) ? err.code : null
  const say = (text: string, stale = STALE.has(code ?? '')): BillingFailure => ({ text, fix: FIX[code ?? ''] ?? null, stale })
  const unknown = (LOOKED_UP as readonly BillingPress[]).includes(press)

  if (!isRefusal(err)) {
    if (unknown) return say("We lost the connection, so we can't tell whether that went through. Look at where your plan stands before you try again.", true)
    return say(`We couldn't reach SchoolMule${press === 'pay' ? ', and nothing was charged' : ''}. Check your connection and try again.`)
  }
  if (code === 'ADDRESS_NEEDED' && (press === 'set-up' || press === 'save-card')) return say("Add your school's billing address to finish.")
  // Of the details, BAD_INPUT says what is wrong with what was typed.
  if (ownerSet && code && AGREED[code] && !(code === 'BAD_INPUT' && press === 'details')) return say(AGREED[code])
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
  if (wasDone(err)) return say(err.message, true)
  if (code === 'OUTCOME_UNKNOWN') return say(err.message, true)
  // Billing was switched off under an open page (or this is an older server).
  if (err.status === 404 && (code === null || code === 'NOT_FOUND')) return say("Plans aren't available right now.", true)
  // The server knows that nothing was changed, and says so.
  const sure = code === 'SERVER_ERROR' || (unknown && code === 'STRIPE_UNAVAILABLE')
  if ((err.status < 500 || sure) && err.message) return say(err.message)
  if (unknown) return say("We didn't hear back in time, so we can't tell whether that went through. Look at where your plan stands before you try again.", true)
  return say(UNANSWERED[press as Exclude<BillingPress, LookedUp>])
}

/** It was done, and only the page couldn't be read after it. */
export const wasDone = (err: unknown): boolean => isRefusal(err) && err.code === 'DONE_RELOAD'

/** The server's own 5xx, said only when it knows that nothing was changed. Any other may come from something in between. */
const SURE_OF_IT = new Set(['BILLING_NOT_READY', 'STRIPE_UNAVAILABLE', 'SERVER_ERROR'])

/** No answer came, or one that doesn't say whether it was done: look it up. */
export const answerWasLost = (err: unknown): boolean => !isRefusal(err) || (err.status >= 500 && !SURE_OF_IT.has(err.code ?? ''))

/** Whether to look up if it was done. Somebody who is at the school's card already is most likely Stripe's own news about the same form. */
export const mayBeDone = (err: unknown, press: LookedUp): boolean =>
  answerWasLost(err) || (isRefusal(err) && err.code === 'CHECKOUT_BUSY' && (press === 'set-up' || press === 'save-card'))

/** What it was about, to know it by: the plan that was asked for, or the card there was before (undefined: not known). */
export interface About {
  plan?: PlanKey
  interval?: BillingInterval
  card?: PaymentCard | null
}

const sameCard = (a: PaymentCard | null, b: PaymentCard | null): boolean => a?.brand === b?.brand && a?.last4 === b?.last4 && a?.expMonth === b?.expMonth && a?.expYear === b?.expYear

/** Whether it was done after all, by what the server says now. */
export function happened(press: LookedUp, b: BillingDetails, about: About = {}): boolean {
  switch (press) {
    case 'set-up': return b.state === 'active' && !b.can.setUpPayment
    case 'save-card': return b.stripeAnswered && b.paymentMethod !== null && about.card !== undefined && !sameCard(about.card, b.paymentMethod)
    case 'pay-now': return b.state === 'active' && b.openInvoice === null
    case 'change': return about.plan !== undefined && about.interval !== undefined && isCurrentChoice(b, about.plan, about.interval)
    case 'cancel': return !hasSubscription(b) || b.ending
    case 'keep': return goesOn(b)
    case 'start-over': return !b.cancelledBeforeStart
  }
}

/** It wasn't: said in place of "we can't tell". */
export function didNotHappen(press: LookedUp, { openInvoice, paymentMethod }: BillingDetails): BillingFailure {
  const words: Record<LookedUp, string> = {
    // It may be the same card, typed in again: what is on file is always true.
    'save-card': paymentMethod ? `The card on file is your ${cardWords(paymentMethod, new Date()).name}. If that isn’t the new one, add it again.` : "We don't see a new card yet. Wait a minute before you add it again.",
    'set-up': "We couldn't finish setting up payment. Wait a minute, then add the card again if this page still asks for it.",
    'pay-now': `That payment didn't go through${openInvoice ? `: ${formatAmount(openInvoice.amountCents)} is still due` : ''}. Try again, or update your card.`,
    change: "Your plan wasn't changed. Try again in a minute.",
    cancel: "Your plan wasn't cancelled. Try again in a minute.",
    keep: 'Your plan is still cancelled. Try again in a minute.',
    'start-over': 'The cancelled plan is still there. Try again in a minute.',
  }
  return { text: words[press], fix: null, stale: false }
}

/** The new amounts to agree to, when they changed between looking and confirming. */
export function newAmounts(err: unknown): PlanPreview | null {
  if (!isRefusal(err) || err.code !== 'PRICE_CHANGED') return null
  return (err.data as { preview?: PlanPreview } | null | undefined)?.preview ?? null
}
