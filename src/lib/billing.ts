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

import { isFullAdmin, matchRoute, type AccessUser } from '@/lib/permissions'
import { torontoDateKey } from '@/lib/studentAccounts'
import type {
  Billing, BillingDetails, BillingInterval, BillingPlan, BillingState, ChargedPrice, ObserveSchoolBilling, PlanKey, SchoolBilling,
} from '@/services/types/billing'

/** Admin Panel → School setup → Plan and billing. */
export const BILLING_PATH = '/admin-panel/billing'
/**
 * The same page, for coming in from outside: a bank that made Stripe's form
 * leave it, and the buttons in billing emails. On a phone with the SchoolMule
 * app every /admin-panel address opens the app, where nobody can pay. This one
 * is claimed by neither platform's list, in no version of the app: never add it
 * to them (public/.well-known, and the app's intentFilters).
 */
export const BILLING_WEB_PATH = '/billing'
export const isBillingPage = (path: string | null): boolean => path === BILLING_PATH || path === BILLING_WEB_PATH
/** Where the menu takes a page to be: the billing page has one entry, for both its addresses. */
export const menuPath = (path: string): string => (path === BILLING_WEB_PATH ? BILLING_PATH : path)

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

export const PLAN_NAMES: Record<PlanKey, string> = { small: 'Small', medium: 'Medium', large: 'Large', custom: 'Custom plan' }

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
//
// A day somebody is told ("by", "ends", "works through") is the server's
// `lastDay`: a day of Toronto's calendar that the school works all of. Never
// work one out from an instant: `readOnlyFrom` is the midnight after it.

/** Whole days from today at the school to a day of the calendar ("2027-01-06"); null for one that isn't there. */
function daysTo(day: string | null | undefined, now: Date): number | null {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const days = (Date.parse(day) - Date.parse(torontoDateKey(now))) / 86_400_000
  return Number.isNaN(days) ? null : days
}

const dateOf = (iso: string | null | undefined): Date | null => {
  const date = iso ? new Date(iso) : null
  return date && !Number.isNaN(date.getTime()) ? date : null
}

/** The day at the school something happens on: a renewal, a first charge, the start of read-only. Not for a deadline. */
export const dayOf = (iso: string | null | undefined): string | null => {
  const date = dateOf(iso)
  return date && torontoDateKey(date)
}

/** From this far away, "January 20" could be either one: a yearly plan's renewal says its year. */
const SAY_YEAR_DAYS = 300

/** "February 6", or "January 20, 2028" for a day most of a year away. `day` is a day of the calendar. */
export const dayText = (day: string, now: Date): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-CA', {
    timeZone: 'UTC', month: 'long', day: 'numeric',
    ...(Math.abs(daysTo(day, now) ?? 0) >= SAY_YEAR_DAYS && { year: 'numeric' }),
  })

/** "February 6", or "today"; null for a day that is over or isn't there. */
function named(day: string | null | undefined, now: Date): string | null {
  const days = daysTo(day, now)
  return days === null || days < 0 ? null : days === 0 ? 'today' : dayText(day as string, now)
}

/** The same with a word before the date, never before "today": " by February 6", " today", or nothing. */
function when(word: 'by' | 'on', day: string | null | undefined, now: Date): string {
  const name = named(day, now)
  return name === null ? '' : name === 'today' ? ' today' : ` ${word} ${name}`
}

const inDays = (days: number): string => (days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`)

const TRIAL_OVER = 'Your free trial has ended.'
const choosePlan = (lastDay: string | null, now: Date): string => `${TRIAL_OVER} Choose a plan${when('by', lastDay, now)} to keep working.`
const updateCard = (lastDay: string | null, now: Date): string => `We couldn't take your payment. Update your card and pay${when('by', lastDay, now)} to keep working.`

/** "SchoolMule works through February 6, then becomes read-only." Null without a day. */
function worksThrough(lastDay: string | null | undefined, now: Date): string | null {
  const name = named(lastDay, now)
  return name && `SchoolMule works through ${name}, then becomes read-only.`
}

/** Whether read-only starts later than right after a plan's last day: trial days can outlast what was paid for. */
function startsLater(readOnlyFrom: string | null | undefined, lastDay: string | null | undefined): boolean {
  const starts = dayOf(readOnlyFrom)
  return Boolean(starts && lastDay) && Date.parse(starts as string) - Date.parse(lastDay as string) > 86_400_000
}

const CANCELLED_BEFORE = 'Your plan was cancelled before it started.'

// ── The line above the page ────────────────────────────────────────────────

/** A trial, or a plan that was cancelled, says nothing until it has this many days left. */
const BANNER_FROM_DAYS_LEFT = 7

export interface Banner {
  /** info: worth knowing. warning: something to do. stopped: nothing can be saved. */
  tone: 'info' | 'warning' | 'stopped'
  text: string
  /** Where it can be dealt with; null for everyone but a full admin. */
  action: { label: string; href: string } | null
}

interface Viewer {
  isFullAdmin: boolean
  /** A parent or a student: they hear only that the school is read-only. */
  family?: boolean
  now: Date
}

const ASK = "Questions? Ask your school's administrator."
const SET_UP = "Set up payment for your school's plan."
const MISSED = "We couldn't take your school's payment. Update your card."
const CHOOSE = { href: BILLING_PATH, label: 'Choose a plan' }
const OPEN = { href: BILLING_PATH, label: 'Open Plan and billing' }

const isSoon = (days: number | null): days is number => days !== null && days <= BANNER_FROM_DAYS_LEFT

/** `cancelledBeforeStart`: no other plan can be chosen while Stripe still has the cancelled one, so the way on is the page, never "Choose a plan". */
function trialBanner({ lastDay, cancelledBeforeStart }: SchoolBilling, { isFullAdmin: admin, now }: Viewer): Banner | null {
  const days = daysTo(lastDay, now)
  if (!isSoon(days)) return null
  // It ran out while the page was open; the next answer from the server says what now.
  if (days < 0) return { tone: 'warning', text: admin ? choosePlan(null, now) : `Your school's free trial has ended. ${ASK}`, action: admin ? CHOOSE : null }
  if (!admin) return { tone: 'info', text: `Your school's free trial ends ${inDays(days)}. ${ASK}`, action: null }
  const ends = `Your free trial ends ${inDays(days)}.`
  return cancelledBeforeStart
    ? { tone: 'info', text: `${CANCELLED_BEFORE} ${ends}`, action: OPEN }
    : { tone: 'info', text: ends, action: CHOOSE }
}

function graceBanner({ lastDay, cancelledBeforeStart }: SchoolBilling, { isFullAdmin: admin, now }: Viewer): Banner {
  const through = worksThrough(lastDay, now)
  if (!admin) {
    const said = through ? `Your school's free trial has ended. ${through}` : "Your school's free trial has ended, and SchoolMule becomes read-only soon."
    return { tone: 'warning', text: `${said} ${ASK}`, action: null }
  }
  return cancelledBeforeStart
    ? { tone: 'warning', text: `${CANCELLED_BEFORE} ${through ?? TRIAL_OVER}`, action: OPEN }
    : { tone: 'warning', text: choosePlan(lastDay ?? null, now), action: CHOOSE }
}

function endingBanner({ lastDay, readOnlyFrom, cancelledBeforeStart }: SchoolBilling, now: Date): Banner | null {
  const days = daysTo(lastDay, now)
  if (!isSoon(days)) return null
  if (days < 0) return { tone: 'warning', text: 'Your plan has ended. Choose a plan to keep working.', action: OPEN }
  if (cancelledBeforeStart) return { tone: 'info', text: `${CANCELLED_BEFORE} ${worksThrough(lastDay, now)}`, action: OPEN }
  const after = startsLater(readOnlyFrom, lastDay)
    ? `SchoolMule becomes read-only on ${dayText(dayOf(readOnlyFrom) as string, now)} unless you choose a plan.`
    : 'After that SchoolMule is read-only until you choose a plan.'
  return { tone: 'info', text: `Your plan ends${when('on', lastDay, now)}. ${after}`, action: OPEN }
}

/** What to say above every page about the school's plan, or null when there is nothing to say. */
export function bannerFor(billing: SchoolBilling | null | undefined, viewer: Viewer): Banner | null {
  if (!billing) return null
  const { isFullAdmin: admin, family, now } = viewer
  const { state, lastDay } = billing
  if (family) return state === 'read_only' ? { tone: 'info', text: "Your school's SchoolMule is read-only for now. You can still see everything.", action: null } : null

  // An agreed plan is between SchoolMule and the school's full administrators. Without a day it holds up nothing.
  if (billing.ownerSet && state !== 'read_only' && !admin) return null
  if (state === 'invited') {
    return lastDay
      ? { tone: 'warning', text: `${SET_UP.slice(0, -1)}${when('by', lastDay, now)} to keep working.`, action: { href: BILLING_PATH, label: 'Set up payment' } }
      : { tone: 'info', text: SET_UP, action: { href: BILLING_PATH, label: 'Set up payment' } }
  }
  if (state === 'payment_failed') return { tone: 'info', text: MISSED, action: { href: BILLING_PATH, label: 'Update your card' } }
  if (state === 'trial') return trialBanner(billing, viewer)
  if (state === 'grace') return graceBanner(billing, viewer)
  if (state === 'past_due') {
    return admin
      ? { tone: 'warning', text: updateCard(lastDay ?? null, now), action: { href: BILLING_PATH, label: 'Update your card' } }
      : { tone: 'warning', text: `Your school's plan needs attention${when('by', lastDay, now)}. Ask your school's administrator.`, action: null }
  }
  if (state === 'active') return billing.ending && admin ? endingBanner(billing, now) : null
  if (state === 'read_only') {
    const text = 'SchoolMule is read-only for your school. You can still see everything, and nothing has been deleted.'
    // The trial or the plan ended, or a card failed. Only the page knows which.
    return admin ? { tone: 'stopped', text, action: OPEN } : { tone: 'stopped', text: `${text} ${ASK}`, action: null }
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
 * A plan that is running, or waiting for its payment: changed on the page,
 * never bought again. The server names a plan for as long as Stripe
 * has its subscription, so a cancelled one with paid days left has none.
 */
export const hasSubscription = ({ state, plan: key, ending }: BillingDetails): boolean =>
  key !== null || state === 'past_due' || (state === 'active' && !ending)

/** The plan is on and paid for. */
export const planIsOn = (b: BillingDetails): boolean => b.state === 'active' && hasSubscription(b)

/** A school with a price of its own, or big enough to need one. */
export const showsOwnPrice = ({ customMonthlyCents, recommendedPlan }: BillingDetails): boolean => customMonthlyCents !== null || recommendedPlan === 'custom'

export interface BillingSummary {
  title: string
  text: string | null
}

const KEPT = "Everyone can still see everything. Nothing has been deleted. While read-only, your school's sign-up page, forms and shop are closed and Muley is off."

function readOnlyTitle(b: BillingDetails): string {
  if (hasSubscription(b)) return "We couldn't take your payment, so SchoolMule is read-only. Update your card and pay to carry on."
  // Read-only from the midnight right after the week that follows the trial: it was the trial that ran out, whatever was chosen in it.
  const [from, graceEnds] = [dateOf(b.readOnlyFrom), dateOf(b.graceEndsAt)]
  const trialRanOut = !b.currentPeriodEnd || (from !== null && graceEnds !== null && from.getTime() === graceEnds.getTime() + 1)
  return `${trialRanOut ? 'Your free trial has ended' : 'Your plan has ended'}, so SchoolMule is read-only. Choose a plan to carry on.`
}

/** A plan chosen in the free trial. Stripe charges the card soon after the trial's last day is over. */
function startingSummary({ charged }: BillingDetails, on: string, now: Date): BillingSummary {
  const later = (daysTo(on, now) ?? 0) > 0
  const then = later ? ' then' : ''
  const less = charged?.discountNote ? ` less your discount (${charged.discountNote}),` : ''
  return {
    title: `Your plan starts ${later ? `on ${dayText(on, now)}` : 'today'}.`,
    text: charged ? `Your card will be charged ${formatPrice(charged.amountCents)}${then},${less} plus applicable taxes.` : `Your card will be charged${then}.`,
  }
}

/** Cancelled in Stripe before its first charge (our own Cancel ends such a plan at once). The page has the two ways out under it. */
function cancelledSummary({ state, lastDay }: BillingDetails, now: Date): BillingSummary {
  const day = named(lastDay, now)
  if (state === 'trial') return { title: CANCELLED_BEFORE, text: day && `Your free trial runs through ${day}.` }
  return { title: CANCELLED_BEFORE, text: [state === 'grace' && TRIAL_OVER, worksThrough(lastDay, now)].filter(Boolean).join(' ') || null }
}

function activeSummary(b: BillingDetails, now: Date): BillingSummary {
  const { plan: key, lastDay, readOnlyFrom } = b
  const starts = dayOf(b.firstChargeOn)
  if (starts) return startingSummary(b, starts, now)
  const name = key && key !== 'custom' ? `${PLAN_NAMES[key]} plan` : null
  if (b.ending) {
    const title = `Your ${name ?? 'plan'} ends${when('on', lastDay, now) || ' soon'}.`
    const keeps = hasSubscription(b)
    if (startsLater(readOnlyFrom, lastDay)) {
      return { title, text: `SchoolMule becomes read-only on ${dayText(dayOf(readOnlyFrom) as string, now)} unless you choose a plan.${keeps ? ' To keep this one, press Keep my plan.' : ''}` }
    }
    return {
      title,
      text: keeps
        ? 'After that SchoolMule is read-only until you choose a plan. To keep it, press Keep my plan.'
        : 'After that SchoolMule is read-only. Choose a plan to carry on without a break.',
    }
  }
  const renews = dayOf(b.currentPeriodEnd)
  return {
    title: name ? `You're on the ${name}.` : key === 'custom' ? "You're on your school's custom plan." : 'Your school has a plan.',
    text: renews && `It renews on ${dayText(renews, now)}.`,
  }
}

/**
 * A plan chosen in the free trial is first charged when the trial ends, unless
 * Stripe is given too little notice (two days). Promised only well before that;
 * Stripe's form always says what is charged and when.
 */
const CHARGED_LATER_FROM_DAYS = 3
const whenCharged = (daysLeft: number | null): string =>
  daysLeft !== null && daysLeft >= CHARGED_LATER_FROM_DAYS
    ? "Choose a plan whenever you are ready. Your card isn't charged until your free trial ends."
    : 'Choose a plan to carry on. The payment form says when your card is charged before you pay.'

/** The state of the school's plan, in a sentence and what follows from it. */
export function billingSummary(b: BillingDetails, now: Date): BillingSummary {
  if (b.cancelledBeforeStart) return cancelledSummary(b, now)
  switch (b.state) {
    case 'trial': {
      const days = daysTo(b.lastDay, now)
      if (days === null) return { title: "You're on a free trial.", text: whenCharged(null) }
      // It ran out while the page was open.
      if (days < 0) return { title: choosePlan(null, now), text: null }
      const on = days === 0 ? '' : `, ${days === 1 ? '' : 'on '}${dayText(b.lastDay as string, now)}`
      return { title: `Your free trial ends ${inDays(days)}${on}.`, text: whenCharged(days) }
    }
    case 'grace':
      return { title: choosePlan(b.lastDay, now), text: 'After that SchoolMule is read-only until you do. Nothing is deleted.' }
    case 'read_only':
      return { title: readOnlyTitle(b), text: KEPT }
    case 'past_due':
      return { title: updateCard(b.lastDay, now), text: 'After that SchoolMule is read-only until it is paid. Nothing is deleted.' }
    case 'active':
      return activeSummary(b, now)
    case 'exempt':
      return { title: "Your school doesn't need a plan.", text: null }
    // An agreed plan has words of its own (lib/agreedPlan agreedSummary).
    case 'invited':
      return { title: SET_UP, text: null }
    case 'payment_failed':
      return { title: MISSED, text: null }
  }
}

const CONFIRM_FOR_MS = 10_000
const CONFIRM_EVERY_MS = 1_500

type Asking = { sleep?: (ms: number) => Promise<void>; signal?: AbortSignal }

/**
 * Asks again for up to ten seconds, until the answer is the one that is waited
 * for: Stripe tells the server a moment later. Answers the last thing the
 * server said (null: nothing).
 */
export async function askUntil(
  read: () => Promise<Billing>,
  isSo: (b: BillingDetails) => boolean,
  { sleep = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms) }), signal }: Asking = {},
): Promise<Billing | null> {
  let last: Billing | null = null
  for (let waited = 0; ; waited += CONFIRM_EVERY_MS) {
    last = await read().catch(() => last)
    if (signal?.aborted || (last?.enabled && isSo(last)) || waited + CONFIRM_EVERY_MS > CONFIRM_FOR_MS) return last
    await sleep(CONFIRM_EVERY_MS)
    if (signal?.aborted) return last
  }
}

/** The payment form is done: until the plan is on. */
export const waitForPlan = (read: () => Promise<Billing>, asking?: Asking): Promise<Billing | null> => askUntil(read, planIsOn, asking)

// ── Observe → Schools (the platform owner) ─────────────────────────────────

export const TRIAL_DAYS_MAX = 90
// The server's bounds (schoolmule-backend/services/billing/rules.js).
const CUSTOM_CENTS_MIN = 100
const CUSTOM_CENTS_MAX = 8_000_000
/** "From $1 to $80,000" */
export const CUSTOM_PRICE_RANGE = `From ${formatPrice(CUSTOM_CENTS_MIN)} to ${formatPrice(CUSTOM_CENTS_MAX)}`

const OBSERVED: Record<BillingState, { label: string; tone: 'neutral' | 'good' | 'warn' | 'bad' }> = {
  exempt: { label: 'Never billed', tone: 'neutral' },
  trial: { label: 'Free trial', tone: 'neutral' },
  grace: { label: 'Trial ended', tone: 'warn' },
  read_only: { label: 'Read-only', tone: 'bad' },
  active: { label: 'Has a plan', tone: 'good' },
  past_due: { label: 'Payment failed', tone: 'bad' },
  // Only of an agreed plan (lib/agreedPlan observeAgreed).
  invited: { label: 'Card not added yet', tone: 'warn' },
  payment_failed: { label: 'Payment failed', tone: 'bad' },
}

type Tone = 'neutral' | 'good' | 'warn' | 'bad'

/** The state of a school's plan for the owner, and what goes with it. "Paying" and "paid to" only for what was really paid. */
function observedPlan(b: ObserveSchoolBilling, now: Date): { label: string; tone: Tone; facts: string[] } {
  const last = named(b.lastDay, now)
  const price = chargedLine(b.charged)
  // The end of the last period that was paid for. Stripe's own (currentPeriodEnd) moves on with an unpaid invoice too.
  const paidTo = dayOf(b.paidTo)
  const starts = dayOf(b.firstChargeOn)
  const since = dayOf(b.pastDueSince)
  const facts = (...said: (string | null | false | undefined)[]): string[] => said.filter((fact): fact is string => Boolean(fact))
  const { label, tone } = OBSERVED[b.state]

  switch (b.state) {
    case 'trial':
      return { label, tone, facts: facts(last && `Ends ${last}`, b.plan && 'Cancelled its plan before it started') }
    case 'grace':
      return { label, tone, facts: facts(last && `Works through ${last}`, b.plan && 'Cancelled its plan before it started') }
    case 'past_due':
      return {
        label: `${label}${since ? when('on', since, now) || ` on ${dayText(since, now)}` : ''}${last ? `, card to be updated ${last === 'today' ? last : `by ${last}`}` : ''}`,
        tone, facts: facts(price && `Price: ${price}`),
      }
    case 'read_only': {
      const trialEnded = dayOf(b.trialEndsAt)
      return {
        label, tone,
        facts: facts(b.plan ? 'Its payment failed' : paidTo ? `Last paid period ended ${dayText(paidTo, now)}` : trialEnded && `Trial ended ${dayText(trialEnded, now)}`),
      }
    }
    case 'active':
      if (starts) return { label: `Plan chosen, first charge${when('on', starts, now) || ' today'}`, tone: 'neutral', facts: facts(price && `Will pay: ${price}`) }
      if (last) return { label: `Cancelled, works through ${last}`, tone: 'warn', facts: [] }
      if (!b.everPaid) return { label: 'Plan chosen, not paid yet', tone: 'neutral', facts: facts(price && `Will pay: ${price}`) }
      return { label, tone, facts: facts(price ? `Paying: ${price}${paidTo ? `, paid to ${dayText(paidTo, now)}` : ''}` : paidTo && `Paid to ${dayText(paidTo, now)}`) }
    case 'exempt':
      // A founder school that nobody has decided about yet pays nothing either.
      return { label: b.exempt ? label : 'Not billed', tone, facts: [] }
    case 'invited':
    case 'payment_failed':
      return { label, tone, facts: [] }
  }
}

/** One school's plan for the owner's list: a label, and the facts under it. */
export function observeBilling(b: ObserveSchoolBilling, now: Date): { label: string; tone: Tone; facts: string[] } {
  const { label, tone, facts } = observedPlan(b, now)
  const hasPlan = b.plan !== null && b.state !== 'trial' && b.state !== 'grace'
  const count = `${b.students} ${b.students === 1 ? 'student' : 'students'}`
  const fits = planForStudents(b.students)
  const own = b.customMonthlyCents === null ? null : { monthlyCents: b.customMonthlyCents, annualCents: customAnnualCents(b.customMonthlyCents) }
  // Said once when it is what it pays already.
  const paysIt = own !== null && b.plan === 'custom' && b.charged?.amountCents === priceIn(own, b.interval ?? 'month')
  return {
    label,
    tone,
    facts: [
      ...(hasPlan && b.plan ? [PLAN_NAMES[b.plan]] : []),
      ...facts,
      hasPlan || b.state === 'exempt' || fits === 'custom' ? count : `${count}, ${PLAN_NAMES[fits]}`,
      ...(own && !paysIt ? [`Price set for this school: ${planPrice(own, 'month')}, for a new subscription`] : []),
    ],
  }
}

/**
 * The day a trial would end with, given this many days more: from its last day,
 * or from today once it is over. Days of Toronto's calendar, as the server adds
 * them, so the clocks changing never moves it. Null outside 1 to 90.
 */
export function trialEndAfter(trialEndsAt: string | null, days: number, now: Date): string | null {
  if (!Number.isInteger(days) || days < 1 || days > TRIAL_DAYS_MAX) return null
  const today = torontoDateKey(now)
  const from = dayOf(trialEndsAt) ?? today
  return new Date(Date.parse(from > today ? from : today) + days * 86_400_000).toISOString().slice(0, 10)
}

// "1,500" and "1,500.50": a comma is only ever a thousands separator. "75,00" is
// 75 dollars to whoever typed it, and read any other way it would be 7,500.
const PRICE = /^\$?(\d+|[1-9]\d{0,2}(?:,\d{3})+)(\.\d{1,2})?$/

/** Cents from "420", "$1,250.50"; null for anything else, and outside CUSTOM_PRICE_RANGE (priceProblem says which). */
export function centsFromDollars(typed: string): number | null {
  const text = typed.trim()
  if (!PRICE.test(text)) return null
  const cents = Math.round(Number(text.replace(/[$,]/g, '')) * 100)
  return cents >= CUSTOM_CENTS_MIN && cents <= CUSTOM_CENTS_MAX ? cents : null
}

/** What is wrong with a price as it was typed; null when nothing is. */
export function priceProblem(typed: string): string | null {
  if (centsFromDollars(typed) !== null) return null
  return typed.trim() === '' || PRICE.test(typed.trim()) ? `Enter a monthly price ${CUSTOM_PRICE_RANGE.replace(/^From/, 'from')}.` : 'Type the price like 75 or 75.50.'
}
