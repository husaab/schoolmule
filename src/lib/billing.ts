// src/lib/billing.ts
// A school's plan with SchoolMule: the plans and their prices, the line above
// the page, what the billing page says in each state, and what Observe shows.
// Pure (billing.test.ts). Days are the school's: Toronto's calendar.
//
// Web only. Every price and every way to pay is here or in a component that
// reads it from here (the website's too), so the app can leave this file out:
// the app shows no prices and no way to pay (store rules). Nothing the app
// copies may import it. The website's pages are drawn on the server, so this
// file can't import a store or the API client.

import { CONTACT_EMAIL } from '@/lib/marketing/site'
import { isFullAdmin, matchRoute, type AccessUser } from '@/lib/permissions'
import { torontoDateKey } from '@/lib/studentAccounts'
import type {
  Billing, BillingDetails, BillingInterval, BillingPlan, BillingState, ChargedPrice, ObserveSchoolBilling, PlanKey, SchoolBilling,
} from '@/services/types/billing'

/** Admin Panel → School setup → Plan and billing. */
export const BILLING_PATH = '/admin-panel/billing'

// ── Plans and prices ───────────────────────────────────────────────────────

/** A year is paid as ten months: two are free. */
const ANNUAL_MONTHS = 10

const plan = (key: PlanKey, name: string, minStudents: number, maxStudents: number, monthlyCents: number) =>
  ({ key, name, minStudents, maxStudents, monthlyCents, annualCents: monthlyCents * ANNUAL_MONTHS }) satisfies BillingPlan

/**
 * What a new plan costs, in Canadian cents. Every feature is in every plan. The
 * website shows these; the billing page shows the server's own list. Change
 * both together (schoolmule-backend/services/billing/rules.js). Never use them
 * for what a school pays now: that is Stripe's figure (chargedPrice).
 */
export const PLANS = [
  plan('small', 'Small', 0, 49, 7_900),
  plan('medium', 'Medium', 50, 150, 17_900),
  plan('large', 'Large', 151, 300, 27_500),
] as const

export const PLAN_NAMES: Record<PlanKey, string> = { small: 'Small', medium: 'Medium', large: 'Large', custom: 'Own price' }

/** "Under 50 students", "50 to 150 students", "Over 300 students": from the plan's own numbers. */
export const planRange = ({ minStudents, maxStudents }: Pick<BillingPlan, 'minStudents' | 'maxStudents'>): string =>
  `${maxStudents === null ? `Over ${minStudents - 1}` : minStudents === 0 ? `Under ${maxStudents + 1}` : `${minStudents} to ${maxStudents}`} students`

/** Schools too big for the plans above. */
export const BIGGER = { minStudents: PLANS[PLANS.length - 1].maxStudents + 1, maxStudents: null }

/** The plan for this many students. A bigger school has a price of its own. */
export const planForStudents = (students: number): PlanKey => PLANS.find((p) => students <= p.maxStudents)?.key ?? 'custom'

/** "$79", "$1,790", "$79.50" */
export const formatPrice = (cents: number): string => {
  const decimals = cents % 100 === 0 ? 0 : 2
  return new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(cents / 100)
}

type Priced = Pick<BillingPlan, 'monthlyCents' | 'annualCents'>

export const priceIn = (p: Priced, interval: BillingInterval): number | null => (interval === 'year' ? p.annualCents : p.monthlyCents)

/** "$79 a month", "$790 a year"; null for a plan without a price. */
export function planPrice(p: Priced, interval: BillingInterval): string | null {
  const cents = priceIn(p, interval)
  return cents === null ? null : `${formatPrice(cents)} a ${interval}`
}

/**
 * "$420 a month": what Stripe charges for the plan a school has, before taxes
 * and before any discount, so say `discountNote` with it. Null when it isn't
 * known: then show no price, never one of ours.
 */
export function chargedPrice(charged: ChargedPrice | null | undefined): string | null {
  if (!charged) return null
  const { amountCents, interval } = charged
  const often = interval === null ? '' : interval === 'month' || interval === 'year' ? ` a ${interval}` : ` every ${interval}`
  return `${formatPrice(amountCents)}${often}`
}

/** "$179 a month, less a discount (20% off for 3 months)", for the owner. */
export function chargedLine(charged: ChargedPrice | null | undefined): string | null {
  const price = chargedPrice(charged)
  return price && charged?.discountNote ? `${price}, less a discount (${charged.discountNote})` : price
}

/** What a year paid at once saves over twelve months, in cents. */
export const annualSaving = (p: Priced): number => (p.monthlyCents ?? 0) * 12 - (p.annualCents ?? 0)

export const customAnnualCents = (monthlyCents: number): number => monthlyCents * ANNUAL_MONTHS

/** "$79": the lowest monthly price, for "from $79 a month". */
export const startingPrice = (): string => formatPrice(Math.min(...PLANS.map((p) => p.monthlyCents)))

// ── Days ───────────────────────────────────────────────────────────────────

const dateOf = (iso: string | null | undefined): Date | null => {
  const date = iso ? new Date(iso) : null
  return date && !Number.isNaN(date.getTime()) ? date : null
}

const dayNumber = (date: Date): number => Date.parse(`${torontoDateKey(date)}T00:00:00Z`) / 86_400_000
const daysUntil = (date: Date, now: Date): number => dayNumber(date) - dayNumber(now)

/** From this far away, "January 20" could be either one: a yearly plan's renewal says its year. */
const SAY_YEAR_DAYS = 300

/** "February 6", or "January 20, 2028" for a day most of a year away. */
const dayText = (date: Date, now: Date): string =>
  date.toLocaleDateString('en-CA', {
    timeZone: 'America/Toronto', month: 'long', day: 'numeric',
    ...(Math.abs(daysUntil(date, now)) >= SAY_YEAR_DAYS && { year: 'numeric' }),
  })

/** " by February 6", " today" on the day itself, and nothing for a date that is gone or unknown. */
function byWhen(iso: string | null | undefined, now: Date): string {
  const date = dateOf(iso)
  if (!date || date <= now) return ''
  return daysUntil(date, now) === 0 ? ' today' : ` by ${dayText(date, now)}`
}

/** " on February 6", " today", or " soon" when the date is gone or unknown. */
const onDay = (iso: string | null | undefined, now: Date): string => byWhen(iso, now).replace(' by ', ' on ') || ' soon'

const inDays = (days: number): string => (days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`)

const TRIAL_OVER = 'Your free trial has ended.'
const choosePlan = (until: string | null, now: Date): string => `${TRIAL_OVER} Choose a plan${byWhen(until, now)} to keep working.`
const updateCard = (until: string | null, now: Date): string => `We couldn't take your payment. Update your card${byWhen(until, now)} to keep working.`

// ── The line above the page ────────────────────────────────────────────────

/** A trial, or a plan that was cancelled, says nothing until it has this many days left. */
const BANNER_FROM_DAYS_LEFT = 7

export interface Banner {
  /** info: worth knowing. warning: something to do. stopped: nothing can be saved. */
  tone: 'info' | 'warning' | 'stopped'
  text: string
  action: { href: string; label: string } | null
}

interface Viewer {
  isFullAdmin: boolean
  /** A parent or a student: they hear only that the school is read-only. */
  family?: boolean
  now: Date
}

const ASK = "Questions? Ask your school's administrator."
const CHOOSE = { href: BILLING_PATH, label: 'Choose a plan' }

function trialBanner({ until, daysLeft }: SchoolBilling, { isFullAdmin: admin, now }: Viewer): Banner | null {
  const ends = dateOf(until)
  // It ran out while the page was open; the next answer from the server says what now.
  if (ends && ends <= now) return { tone: 'warning', text: admin ? choosePlan(null, now) : `Your school's free trial has ended. ${ASK}`, action: admin ? CHOOSE : null }
  const days = ends ? daysUntil(ends, now) : daysLeft
  if (days === null || days > BANNER_FROM_DAYS_LEFT) return null
  return admin
    ? { tone: 'info', text: `Your free trial ends ${inDays(days)}.`, action: CHOOSE }
    : { tone: 'info', text: `Your school's free trial ends ${inDays(days)}. ${ASK}`, action: null }
}

function endingBanner({ until, daysLeft, readOnlyFrom }: SchoolBilling, now: Date): Banner | null {
  const action = { href: BILLING_PATH, label: 'Open Plan and billing' }
  const ends = dateOf(until)
  if (ends && ends <= now) return { tone: 'warning', text: 'Your plan has ended. Choose a plan to keep working.', action }
  const days = ends ? daysUntil(ends, now) : daysLeft
  if (days === null || days > BANNER_FROM_DAYS_LEFT) return null
  const when = ends ? onDay(until, now) : ` ${inDays(days)}`
  // Trial days can outlast what was paid for.
  const stops = dateOf(readOnlyFrom)
  const after = stops && ends && daysUntil(stops, ends) > 0
    ? `SchoolMule becomes read-only on ${dayText(stops, now)} unless you choose a plan.`
    : 'After that SchoolMule is read-only until you choose a plan.'
  return { tone: 'info', text: `Your plan ends${when}. ${after}`, action }
}

/** What to say above every page about the school's plan, or null when there is nothing to say. */
export function bannerFor(billing: SchoolBilling | null | undefined, viewer: Viewer): Banner | null {
  if (!billing) return null
  const { isFullAdmin: admin, family, now } = viewer
  const { state, until } = billing
  if (family) return state === 'read_only' ? { tone: 'info', text: "Your school's SchoolMule is read-only for now. You can still see everything.", action: null } : null

  if (state === 'trial') return trialBanner(billing, viewer)
  if (state === 'grace') {
    return admin
      ? { tone: 'warning', text: choosePlan(until, now), action: CHOOSE }
      : { tone: 'warning', text: `Your school's free trial has ended. SchoolMule becomes read-only${onDay(until, now)}. ${ASK}`, action: null }
  }
  if (state === 'past_due') {
    return admin
      ? { tone: 'warning', text: updateCard(until, now), action: { href: BILLING_PATH, label: 'Update your card' } }
      : { tone: 'warning', text: `Your school's plan needs attention${byWhen(until, now)}. Ask your school's administrator.`, action: null }
  }
  if (state === 'active') return billing.ending && admin ? endingBanner(billing, now) : null
  if (state === 'read_only') {
    const text = 'SchoolMule is read-only for your school. You can still see everything, and nothing has been deleted.'
    // The trial or the plan ended, or a card failed. Only the page knows which.
    return admin
      ? { tone: 'stopped', text, action: { href: BILLING_PATH, label: 'Open Plan and billing' } }
      : { tone: 'stopped', text: `${text} ${ASK}`, action: null }
  }
  return null
}

/**
 * Whether the line belongs on a page: every page of the school's own, and not
 * on the way in (sign-in, sign-up, an emailed link) or in Observe.
 */
export function noticeShowsOn(path: string): boolean {
  const match = matchRoute(path)
  return match?.rule.kind !== 'portal' || match.path === '/parent' || match.path === '/student'
}

// ── Who sees the page ──────────────────────────────────────────────────────

type BillingUser = AccessUser & { schoolBilling?: SchoolBilling | null }

/**
 * Whether Plan and billing exists for this person: a full admin of a school
 * that pays here. The session says (null for every school from before plans,
 * and where plans are off); once GET /billing has answered, that does.
 */
export function billingPageShows(user: BillingUser, billing?: Billing | null): boolean {
  if (!isFullAdmin(user)) return false
  if (billing) return billing.enabled && billing.state !== 'exempt'
  return Boolean(user.schoolBilling) && user.schoolBilling?.state !== 'exempt'
}

/** The menu's trial line opens the page, where there is one. */
export const trialLinksToBilling = (user: BillingUser): boolean => billingPageShows(user)

// ── The page ───────────────────────────────────────────────────────────────

/**
 * A plan that is running, or waiting for its payment: changed in Stripe's
 * portal, never bought again. The server names a plan for as long as Stripe
 * has its subscription, so a cancelled one with paid days left has none.
 */
export const hasSubscription = ({ state, plan: key, cancelAtPeriodEnd }: BillingDetails): boolean =>
  key !== null || state === 'past_due' || (state === 'active' && !cancelAtPeriodEnd)

/** The plan is on and paid for. */
export const planIsOn = (b: BillingDetails): boolean => b.state === 'active' && hasSubscription(b)

/**
 * A plan chosen in the free trial and cancelled before its first charge. The
 * trial goes on; the server refuses a new plan until Stripe has closed this one.
 */
export const cancelledBeforeStart = ({ state, plan: key, cancelAtPeriodEnd }: BillingDetails): boolean =>
  key !== null && cancelAtPeriodEnd && (state === 'trial' || state === 'grace')

/** A school with a price of its own, or big enough to need one. */
export const showsOwnPrice = ({ customMonthlyCents, recommendedPlan }: BillingDetails): boolean => customMonthlyCents !== null || recommendedPlan === 'custom'

export interface BillingSummary {
  title: string
  text: string | null
}

const KEPT = "Everyone can still see everything. Nothing has been deleted. While read-only, your school's sign-up page, forms and shop are closed and Muley is off."

function readOnlyTitle(b: BillingDetails): string {
  if (hasSubscription(b)) return "We couldn't take your payment, so SchoolMule is read-only. Update your card to carry on."
  // Read-only from the end of the week after the trial: it was the trial that ran out, whatever was chosen in it.
  const trialRanOut = !b.currentPeriodEnd || (b.readOnlyFrom !== null && b.readOnlyFrom === b.graceEndsAt)
  return `${trialRanOut ? 'Your free trial has ended' : 'Your plan has ended'}, so SchoolMule is read-only. Choose a plan to carry on.`
}

function startingSummary({ charged }: BillingDetails, on: Date, now: Date): BillingSummary {
  const when = daysUntil(on, now) <= 0 ? 'today' : `on ${dayText(on, now)}`
  const less = charged?.discountNote ? ` less your discount (${charged.discountNote}),` : ''
  return {
    title: `Your plan starts ${when}.`,
    text: charged ? `Your card will be charged ${formatPrice(charged.amountCents)} then,${less} plus applicable taxes.` : 'Your card will be charged then.',
  }
}

/** Cancelled before the first charge, while Stripe still has the subscription. */
function cancelledSummary(b: BillingDetails, now: Date): BillingSummary {
  const said = 'You cancelled your plan before it started'
  const ends = dateOf(b.trialEndsAt)
  if (b.state === 'trial' && ends && ends > now) {
    return { title: `${said}. Your free trial runs to ${dayText(ends, now)}.`, text: 'To keep the plan after all, open Manage billing.' }
  }
  const stops = dateOf(b.graceEndsAt)
  return {
    title: `${said}, and your free trial has ended.`,
    text: `You can choose a plan here as soon as Stripe has closed the old one.${stops ? ` Everything keeps working until ${dayText(stops, now)}.` : ''}`,
  }
}

function activeSummary(b: BillingDetails, now: Date): BillingSummary {
  const { plan: key, currentPeriodEnd, cancelAtPeriodEnd, readOnlyFrom } = b
  const starts = dateOf(b.firstChargeOn)
  if (starts) return startingSummary(b, starts, now)
  const end = dateOf(currentPeriodEnd)
  const name = key && key !== 'custom' ? `${PLAN_NAMES[key]} plan` : null
  if (cancelAtPeriodEnd) {
    const title = `Your ${name ?? 'plan'} ends${end ? ` on ${dayText(end, now)}` : ' soon'}.`
    const keeps = hasSubscription(b)
    const stops = dateOf(readOnlyFrom)
    // Trial days that run past what was paid for still count.
    if (stops && end && daysUntil(stops, end) > 0) {
      return { title, text: `SchoolMule becomes read-only on ${dayText(stops, now)} unless you choose a plan.${keeps ? ' To keep this one, open Manage billing.' : ''}` }
    }
    return {
      title,
      text: keeps
        ? 'After that SchoolMule is read-only until you choose a plan. To keep it, open Manage billing.'
        : 'After that SchoolMule is read-only. Choose a plan to carry on without a break.',
    }
  }
  return {
    title: name ? `You're on the ${name}.` : key === 'custom' ? "You're on your school's own plan." : 'Your school has a plan.',
    text: end ? `It renews on ${dayText(end, now)}.` : null,
  }
}

/**
 * A plan chosen in the free trial is first charged when the trial ends, unless
 * Stripe is given too little notice (two days). Promised only well before that;
 * Stripe's own page always says what is charged and when.
 */
const CHARGED_LATER_FROM_DAYS = 3
const whenCharged = (daysLeft: number | null): string =>
  daysLeft !== null && daysLeft >= CHARGED_LATER_FROM_DAYS
    ? "Choose a plan whenever you are ready. Your card isn't charged until your free trial ends."
    : 'Choose a plan to carry on. Stripe shows when your card is charged before you pay.'

/** The state of the school's plan, in a sentence and what follows from it. */
export function billingSummary(b: BillingDetails, now: Date): BillingSummary {
  if (cancelledBeforeStart(b)) return cancelledSummary(b, now)
  switch (b.state) {
    case 'trial': {
      const ends = dateOf(b.trialEndsAt)
      if (!ends) return { title: "You're on a free trial.", text: whenCharged(null) }
      if (ends <= now) return { title: choosePlan(b.graceEndsAt, now), text: null }
      const days = daysUntil(ends, now)
      const on = days <= 0 ? '' : days === 1 ? `, ${dayText(ends, now)}` : `, on ${dayText(ends, now)}`
      return { title: `Your free trial ends ${inDays(days)}${on}.`, text: whenCharged(days) }
    }
    case 'grace':
      return { title: choosePlan(b.graceEndsAt ?? b.readOnlyFrom, now), text: 'After that SchoolMule is read-only until you do. Nothing is deleted.' }
    case 'read_only':
      return { title: readOnlyTitle(b), text: KEPT }
    case 'past_due':
      return { title: updateCard(b.readOnlyFrom, now), text: 'After that SchoolMule is read-only until it is paid. Nothing is deleted.' }
    case 'active':
      return activeSummary(b, now)
    case 'exempt':
      return { title: "Your school doesn't need a plan.", text: null }
  }
}

export interface BillingFailure {
  text: string
  /** Manage billing is the way out. */
  manage: boolean
}

type Refusal = { status: number; code: string | null; message: string }
const isRefusal = (err: unknown): err is Refusal => err instanceof Error && typeof (err as { status?: unknown }).status === 'number'

/** What to say when a page of Stripe's couldn't be opened. Nothing has been paid by then. `err` is what the API client threw. */
export function billingFailure(err: unknown): BillingFailure {
  const say = (text: string, manage = false): BillingFailure => ({ text, manage })
  if (!isRefusal(err)) return say("We couldn't reach SchoolMule, and nothing was charged. Check your connection and try again.")
  switch (err.code) {
    case 'ALREADY_SUBSCRIBED': return say('Your school already has a plan. To change it, open Manage billing.', true)
    case 'CHECKOUT_BUSY': return say('A payment for your school is still being confirmed. Try again in a few minutes.')
    case 'CUSTOM_PRICE_NEEDED': return say(`We need to agree a price for your school first. Email ${CONTACT_EMAIL}.`)
    case 'BILLING_NOT_READY': return say(`Paying online isn't ready yet, and nothing was charged. Email ${CONTACT_EMAIL}.`)
    case 'BILLING_NOT_NEEDED': return say("Your school doesn't need a plan. There is nothing to pay.")
    case 'NO_CUSTOMER': return say('There is no billing to manage yet. Choose a plan first.')
  }
  return say(err.status < 500 && err.message ? err.message : "The payment page didn't open, and nothing was charged. Try again in a minute.")
}

/** Whether what our server gave for one of Stripe's pages is an address a browser should open. */
export const isWebAddress = (address: unknown): address is string => typeof address === 'string' && /^https?:\/\/[^/]/i.test(address)

const CONFIRM_FOR_MS = 10_000
const CONFIRM_EVERY_MS = 1_500

/**
 * Back from paying: Stripe tells the server a moment later, so ask again for up
 * to ten seconds. Answers the last thing the server said (null: nothing).
 */
export async function waitForPlan(
  read: () => Promise<Billing>,
  { sleep = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms) }), signal }: { sleep?: (ms: number) => Promise<void>; signal?: AbortSignal } = {},
): Promise<Billing | null> {
  let last: Billing | null = null
  for (let waited = 0; ; waited += CONFIRM_EVERY_MS) {
    last = await read().catch(() => last)
    if (signal?.aborted || (last?.enabled && planIsOn(last)) || waited + CONFIRM_EVERY_MS > CONFIRM_FOR_MS) return last
    await sleep(CONFIRM_EVERY_MS)
    if (signal?.aborted) return last
  }
}

// ── Observe → Schools (the platform owner) ─────────────────────────────────

export const TRIAL_DAYS_MAX = 90
// The server's bounds (schoolmule-backend/services/billing/rules.js).
const CUSTOM_CENTS_MIN = 100
const CUSTOM_CENTS_MAX = 8_000_000
/** "From $1 to $80,000" */
export const CUSTOM_PRICE_RANGE = `From ${formatPrice(CUSTOM_CENTS_MIN)} to ${formatPrice(CUSTOM_CENTS_MAX)}`

const OBSERVED: Record<BillingState, { label: string; tone: 'neutral' | 'good' | 'warn' | 'bad' }> = {
  exempt: { label: 'Never pays', tone: 'neutral' },
  trial: { label: 'Free trial', tone: 'neutral' },
  grace: { label: 'Trial ended', tone: 'warn' },
  read_only: { label: 'Read-only', tone: 'bad' },
  active: { label: 'Has a plan', tone: 'good' },
  past_due: { label: 'Payment failed', tone: 'bad' },
}

/**
 * When a plan chosen in the free trial is first charged, for the owner's list,
 * which isn't told: the subscription's first period ends with the trial. One
 * that is paid for already runs a month or more past it.
 */
function firstChargeOf({ state, plan: key, currentPeriodEnd, trialEndsAt }: ObserveSchoolBilling, now: Date): Date | null {
  const [ends, trial] = [dateOf(currentPeriodEnd), dateOf(trialEndsAt)]
  if (state !== 'active' || key === null || !ends || !trial || trial <= now) return null
  return Math.abs(ends.getTime() - trial.getTime()) < 86_400_000 ? ends : null
}

/** One school's plan for the owner's list: a label, and the facts under it. */
export function observeBilling(b: ObserveSchoolBilling, now: Date) {
  const onTrial = b.state === 'trial' || b.state === 'grace'
  const paid = b.plan !== null && !onTrial && b.state !== 'exempt'
  const starts = firstChargeOf(b, now)
  // Cancelled, with or without paid days left: no plan any more, but it did pay.
  const didPay = !paid && !onTrial && b.state !== 'exempt' && b.currentPeriodEnd !== null
  const own = b.customMonthlyCents === null ? null : { monthlyCents: b.customMonthlyCents, annualCents: customAnnualCents(b.customMonthlyCents) }
  const facts: string[] = []

  if (paid && b.plan) {
    facts.push(PLAN_NAMES[b.plan])
    const price = chargedLine(b.charged)
    if (price) facts.push(`${starts ? 'Will pay' : 'Paying'}: ${price}`)
  }
  if (starts) facts.push(`First charge ${dayText(starts, now)}`)
  // Its trial can't be extended until Stripe has closed the subscription.
  if (onTrial && b.plan !== null) facts.push('Cancelled its plan before it started')
  const until = starts ? null : dateOf(paid || didPay ? b.currentPeriodEnd : b.state === 'exempt' ? null : b.trialEndsAt)
  if (until) facts.push(`${paid || didPay ? 'Paid to' : until > now ? 'Trial ends' : 'Trial ended'} ${dayText(until, now)}`)

  const count = `${b.students} ${b.students === 1 ? 'student' : 'students'}`
  const fits = planForStudents(b.students)
  facts.push(paid || b.state === 'exempt' || fits === 'custom' ? count : `${count}, ${PLAN_NAMES[fits]}`)
  if (own) facts.push(`Price set for this school: ${planPrice(own, 'month')}, for a new subscription`)
  const seen = didPay && b.state === 'active' ? { label: 'Cancelled', tone: 'warn' as const } : OBSERVED[b.state]
  return { ...seen, facts }
}

/**
 * The day a trial would end with, given this many days more: from its last day,
 * or from today once it is over. Days of Toronto's calendar, as the server adds
 * them, so the clocks changing never moves it. Answers noon of that day; null
 * outside 1 to 90.
 */
export function trialEndAfter(trialEndsAt: string | null, days: number, now: Date): Date | null {
  if (!Number.isInteger(days) || days < 1 || days > TRIAL_DAYS_MAX) return null
  const from = new Date(Math.max(dateOf(trialEndsAt)?.getTime() ?? 0, now.getTime()))
  // 17:00 UTC is noon or one o'clock in Toronto.
  return new Date((dayNumber(from) + days) * 86_400_000 + 17 * 3_600_000)
}

/** Cents from "420", "$1,250.50"; null for anything outside CUSTOM_PRICE_RANGE. */
export function centsFromDollars(typed: string): number | null {
  const text = typed.trim().replace(/^\$/, '').replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  const cents = Math.round(Number(text) * 100)
  return cents >= CUSTOM_CENTS_MIN && cents <= CUSTOM_CENTS_MAX ? cents : null
}

/** The date of a trial or a price change, for the owner's dialogs. */
export const billingDay = (date: Date, now: Date): string => dayText(date, now)
