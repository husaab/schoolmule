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
const updateCard = (lastDay: string | null, now: Date): string => `We couldn't take your payment. Update your card${when('by', lastDay, now)} to keep working.`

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

/** A link, or one of the two ways out of a plan that was cancelled before it started (SchoolNotice, PlanAndBilling). */
export type BannerAction = { label: string; href: string } | { label: string; does: 'undo' | 'start-over' }

export interface Banner {
  /** info: worth knowing. warning: something to do. stopped: nothing can be saved. */
  tone: 'info' | 'warning' | 'stopped'
  text: string
  actions: readonly BannerAction[]
}

interface Viewer {
  isFullAdmin: boolean
  /** A parent or a student: they hear only that the school is read-only. */
  family?: boolean
  now: Date
}

const ASK = "Questions? Ask your school's administrator."
const CHOOSE: BannerAction = { href: BILLING_PATH, label: 'Choose a plan' }
const OPEN: BannerAction = { href: BILLING_PATH, label: 'Open Plan and billing' }
/** No other plan can be chosen while Stripe still has the cancelled one, so never "Choose a plan" here. */
export const CANCELLED_ACTIONS = [{ does: 'undo', label: 'Undo in Manage billing' }, { does: 'start-over', label: 'Choose a different plan' }] as const

const isSoon = (days: number | null): days is number => days !== null && days <= BANNER_FROM_DAYS_LEFT

function trialBanner({ lastDay, cancelledBeforeStart }: SchoolBilling, { isFullAdmin: admin, now }: Viewer): Banner | null {
  const days = daysTo(lastDay, now)
  if (!isSoon(days)) return null
  // It ran out while the page was open; the next answer from the server says what now.
  if (days < 0) return { tone: 'warning', text: admin ? choosePlan(null, now) : `Your school's free trial has ended. ${ASK}`, actions: admin ? [CHOOSE] : [] }
  if (!admin) return { tone: 'info', text: `Your school's free trial ends ${inDays(days)}. ${ASK}`, actions: [] }
  const ends = `Your free trial ends ${inDays(days)}.`
  return cancelledBeforeStart
    ? { tone: 'info', text: `${CANCELLED_BEFORE} ${ends}`, actions: CANCELLED_ACTIONS }
    : { tone: 'info', text: ends, actions: [CHOOSE] }
}

function graceBanner({ lastDay, cancelledBeforeStart }: SchoolBilling, { isFullAdmin: admin, now }: Viewer): Banner {
  const through = worksThrough(lastDay, now)
  if (!admin) {
    const said = through ? `Your school's free trial has ended. ${through}` : "Your school's free trial has ended, and SchoolMule becomes read-only soon."
    return { tone: 'warning', text: `${said} ${ASK}`, actions: [] }
  }
  return cancelledBeforeStart
    ? { tone: 'warning', text: `${CANCELLED_BEFORE} ${through ?? TRIAL_OVER}`, actions: CANCELLED_ACTIONS }
    : { tone: 'warning', text: choosePlan(lastDay ?? null, now), actions: [CHOOSE] }
}

function endingBanner({ lastDay, readOnlyFrom, cancelledBeforeStart }: SchoolBilling, now: Date): Banner | null {
  const days = daysTo(lastDay, now)
  if (!isSoon(days)) return null
  if (days < 0) return { tone: 'warning', text: 'Your plan has ended. Choose a plan to keep working.', actions: [OPEN] }
  if (cancelledBeforeStart) return { tone: 'info', text: `${CANCELLED_BEFORE} ${worksThrough(lastDay, now)}`, actions: CANCELLED_ACTIONS }
  const after = startsLater(readOnlyFrom, lastDay)
    ? `SchoolMule becomes read-only on ${dayText(dayOf(readOnlyFrom) as string, now)} unless you choose a plan.`
    : 'After that SchoolMule is read-only until you choose a plan.'
  return { tone: 'info', text: `Your plan ends${when('on', lastDay, now)}. ${after}`, actions: [OPEN] }
}

/** What to say above every page about the school's plan, or null when there is nothing to say. */
export function bannerFor(billing: SchoolBilling | null | undefined, viewer: Viewer): Banner | null {
  if (!billing) return null
  const { isFullAdmin: admin, family, now } = viewer
  const { state, lastDay } = billing
  if (family) return state === 'read_only' ? { tone: 'info', text: "Your school's SchoolMule is read-only for now. You can still see everything.", actions: [] } : null

  if (state === 'trial') return trialBanner(billing, viewer)
  if (state === 'grace') return graceBanner(billing, viewer)
  if (state === 'past_due') {
    return admin
      ? { tone: 'warning', text: updateCard(lastDay ?? null, now), actions: [{ href: BILLING_PATH, label: 'Update your card' }] }
      : { tone: 'warning', text: `Your school's plan needs attention${when('by', lastDay, now)}. Ask your school's administrator.`, actions: [] }
  }
  if (state === 'active') return billing.ending && admin ? endingBanner(billing, now) : null
  if (state === 'read_only') {
    const text = 'SchoolMule is read-only for your school. You can still see everything, and nothing has been deleted.'
    // The trial or the plan ended, or a card failed. Only the page knows which.
    return admin ? { tone: 'stopped', text, actions: [OPEN] } : { tone: 'stopped', text: `${text} ${ASK}`, actions: [] }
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
  if (hasSubscription(b)) return "We couldn't take your payment, so SchoolMule is read-only. Update your card to carry on."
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

/** Cancelled before its first charge. The page has the two ways out under it (CANCELLED_ACTIONS). */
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
      return { title, text: `SchoolMule becomes read-only on ${dayText(dayOf(readOnlyFrom) as string, now)} unless you choose a plan.${keeps ? ' To keep this one, open Manage billing.' : ''}` }
    }
    return {
      title,
      text: keeps
        ? 'After that SchoolMule is read-only until you choose a plan. To keep it, open Manage billing.'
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
 * Stripe's own page always says what is charged and when.
 */
const CHARGED_LATER_FROM_DAYS = 3
const whenCharged = (daysLeft: number | null): string =>
  daysLeft !== null && daysLeft >= CHARGED_LATER_FROM_DAYS
    ? "Choose a plan whenever you are ready. Your card isn't charged until your free trial ends."
    : 'Choose a plan to carry on. Stripe shows when your card is charged before you pay.'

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
  }
}

export interface BillingFailure {
  text: string
  /** Manage billing is the way out. */
  manage: boolean
  /** The plan isn't what the page shows: read it again. */
  stale: boolean
}

/** What somebody pressed: Choose this plan, Manage billing (or Update your card), or Choose a different plan. */
export type BillingPress = 'pay' | 'manage' | 'start-over'

type Refusal = { status: number; code: string | null; message: string }
const isRefusal = (err: unknown): err is Refusal => err instanceof Error && typeof (err as { status?: unknown }).status === 'number'

const UNANSWERED: Record<BillingPress, string> = {
  pay: "The payment page didn't open, and nothing was charged. Try again in a minute.",
  manage: "Your billing page didn't open. Try again in a minute.",
  'start-over': "We couldn't clear the cancelled plan. Try again in a minute.",
}

/** What to say when a press came to nothing. Nothing has been paid by then. `err` is what the API client threw. */
export function billingFailure(err: unknown, press: BillingPress): BillingFailure {
  const say = (text: string, more: Partial<BillingFailure> = {}): BillingFailure => ({ text, manage: false, stale: false, ...more })
  const paying = press === 'pay'
  if (!isRefusal(err)) return say(`We couldn't reach SchoolMule${paying ? ', and nothing was charged' : ''}. Check your connection and try again.`)
  switch (err.code) {
    case 'ALREADY_SUBSCRIBED': return say('Your school already has a plan. To change it, open Manage billing.', { manage: true, stale: true })
    case 'NOT_CANCELLED': return say('That plan is no longer cancelled, so nothing was changed.', { stale: true })
    case 'CHECKOUT_BUSY':
      return say(paying ? 'A payment for your school is still being confirmed. Try again in a few minutes.' : 'Someone at your school is choosing a plan right now. Try again in a minute.')
    case 'CUSTOM_PRICE_NEEDED': return say(`We need to agree on a price for your school first. Email ${CONTACT_EMAIL}.`)
    case 'BILLING_NOT_READY':
      return say(`${paying ? "Paying online isn't ready yet, and nothing was charged." : "This isn't available right now."} Email ${CONTACT_EMAIL}.`)
    case 'BILLING_NOT_NEEDED': return say("Your school doesn't need a plan. There is nothing to pay.")
    case 'NO_CUSTOMER': return say('There is no billing to manage yet. Choose a plan first.')
  }
  return say(err.status < 500 && err.message ? err.message : UNANSWERED[press])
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

type Tone = 'neutral' | 'good' | 'warn' | 'bad'

/** The state of a school's plan for the owner, and what goes with it. "Paying" and "paid to" only for what was really paid. */
function observedPlan(b: ObserveSchoolBilling, now: Date): { label: string; tone: Tone; facts: string[] } {
  const last = named(b.lastDay, now)
  const price = chargedLine(b.charged)
  // The end of the last period that was paid for. Stripe's own (currentPeriodEnd) moves on with an unpaid invoice too.
  const paidTo = dayOf(b.paidTo)
  const starts = dayOf(b.firstChargeOn)
  const facts = (...said: (string | null | false | undefined)[]): string[] => said.filter((fact): fact is string => Boolean(fact))
  const { label, tone } = OBSERVED[b.state]

  switch (b.state) {
    case 'trial':
      return { label, tone, facts: facts(last && `Ends ${last}`, b.plan && 'Cancelled its plan before it started') }
    case 'grace':
      return { label, tone, facts: facts(last && `Works through ${last}`, b.plan && 'Cancelled its plan before it started') }
    case 'past_due':
      return { label: `${label}${last ? `, card to be updated ${last === 'today' ? last : `by ${last}`}` : ''}`, tone, facts: facts(price && `Price: ${price}`) }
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

/** Cents from "420", "$1,250.50"; null for anything outside CUSTOM_PRICE_RANGE. */
export function centsFromDollars(typed: string): number | null {
  const text = typed.trim().replace(/^\$/, '').replace(/,/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  const cents = Math.round(Number(text) * 100)
  return cents >= CUSTOM_CENTS_MIN && cents <= CUSTOM_CENTS_MAX ? cents : null
}
