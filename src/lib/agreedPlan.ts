// src/lib/agreedPlan.ts
// A plan agreed between SchoolMule and a school that was here before sign-up
// opened: so much a month from this month, nothing in those two, so much from
// that one. The owner writes it down in Observe, the school reads it on Plan and
// billing, and both read the same sentence (termsInWords). Pure
// (agreedPlan.test.ts).
//
// Web only, like lib/billing: the app shows no prices and no way to pay. A
// school with such a plan never sees our list, and nothing here adds up money.

import { torontoDateKey } from '@/lib/studentAccounts'
import type { AgreedTerm, BillingDetails, ObserveSchoolBilling, WithTax } from '@/services/types/billing'
import { centsFromDollars, dayOf, dayText, formatPrice, priceProblem } from './billing'

// ── Months ("2027-01"), on the school's calendar ───────────────────────────

export const thisMonth = (now: Date): string => torontoDateKey(now).slice(0, 7)

export function addMonths(month: string, n: number): string {
  const [year, m] = month.split('-').map(Number)
  const count = year * 12 + m - 1 + n
  return `${Math.floor(count / 12)}-${String((count % 12) + 1).padStart(2, '0')}`
}

const named = (month: string, options: Intl.DateTimeFormatOptions): string => new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', ...options })
/** "January 2027" */
export const monthName = (month: string): string => named(month, { month: 'long', year: 'numeric' })

/** "July and August 2027", "January to June 2027", "December 2027 and January 2028": both months are in it. */
function span(from: string, last: string): string {
  const first = from.slice(0, 4) === last.slice(0, 4) ? named(from, { month: 'long' }) : monthName(from)
  return `${first} ${addMonths(from, 1) === last ? 'and' : 'to'} ${monthName(last)}`
}

/** "January 1, 2027": always with its year, as the terms are. */
const fullDay = (day: string): string => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-CA', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })

// ── The terms ──────────────────────────────────────────────────────────────

/** What goes with a price before tax: the tax the server names, once it knows which one applies. Never guessed, so that the owner and the school read the same. */
export const taxWords = ({ taxLabel }: { taxLabel?: string | null }): string => (taxLabel ? `plus ${taxLabel}` : 'plus applicable taxes')

/** Without the lines that change nothing: the same price again, or not billed after not billed. The server leaves them out too. */
export const changesOnly = (terms: readonly AgreedTerm[]): AgreedTerm[] => terms.filter((term, i) => i === 0 || term.monthlyCents !== terms[i - 1].monthlyCents)

/**
 * "$75 a month plus HST until June 2027. Not billed in July and August 2027.
 * $150 a month from September 2027." What is behind isn't said any more, and the
 * tax is said once.
 */
export function termsInWords(terms: readonly AgreedTerm[], now: Date, tax: string): string {
  const today = thisMonth(now)
  let withTax = ` ${tax}`
  const price = (cents: number, often: string) => {
    const said = `${formatPrice(cents)}${often}${withTax}`
    withTax = ''
    return said
  }
  return terms.flatMap(({ from, monthlyCents }, i) => {
    const next = terms[i + 1]
    const last = next ? addMonths(next.from, -1) : null
    if (last !== null && last < today) return []
    const begun = from <= today
    if (monthlyCents === null) {
      const start = begun ? today : from
      if (last === null) return [begun ? 'Not billed from now on.' : `Not billed from ${monthName(from)} on.`]
      if (start === last) return [`Not billed in ${monthName(last)}.`]
      return [`Not billed ${addMonths(start, 1) === last ? 'in' : 'from'} ${span(start, last)}.`]
    }
    if (last === null) return [`${price(monthlyCents, ' a month')}${begun ? '' : ` from ${monthName(from)}`}.`]
    if (begun) return [`${price(monthlyCents, ' a month')} until ${monthName(last)}.`]
    return [from === last ? `${price(monthlyCents, '')} for ${monthName(from)}.` : `${price(monthlyCents, ' a month')} from ${span(from, last)}.`]
  }).join(' ')
}

// ── What the school reads ──────────────────────────────────────────────────

type Charged = Pick<BillingDetails, 'nextCharge' | 'taxLabel'>
const dayNow = (now: Date): string => torontoDateKey(now)

/** "$84.75 ($75 plus $9.75 HST)", as the server works it out, or "$75 plus applicable taxes" while it can't. */
function amountWords(cents: number, { totalCents, taxCents }: WithTax, taxLabel?: string | null): string {
  const price = formatPrice(cents)
  if (typeof totalCents !== 'number' || typeof taxCents !== 'number') return `${price} ${taxWords({ taxLabel })}`
  return taxCents === 0 ? formatPrice(totalCents) : `${formatPrice(totalCents)} (${price} plus ${formatPrice(taxCents)} ${taxLabel || 'tax'})`
}

/** "$84.75 ($75 plus $9.75 HST) on March 1, 2027": the next charge. Null when nothing is charged again. */
export function nextChargeWords({ nextCharge, taxLabel }: Charged, now: Date): string | null {
  if (!nextCharge) return null
  const { on, monthlyCents } = nextCharge
  return `${amountWords(monthlyCents, nextCharge, taxLabel)} ${on === dayNow(now) ? 'today' : `on ${fullDay(on)}`}`
}

/** Before a card is typed in: when it is charged, and how much. Stripe's form for a card says none of it. */
export function setUpWords(b: Charged & Pick<BillingDetails, 'dueAtSetupCents' | 'dueAtSetup'>, now: Date): string {
  if (b.dueAtSetupCents === null) return 'Each month is charged to your card on the 1st.'
  if (b.dueAtSetupCents > 0) return `Your card is charged ${amountWords(b.dueAtSetupCents, b.dueAtSetup ?? {}, b.dueAtSetup?.taxLabel ?? b.taxLabel)} when you add it${b.nextCharge ? `, and the next charge is on ${fullDay(b.nextCharge.on)}` : ''}.`
  const next = nextChargeWords(b, now)
  // Early on the 1st the charge is still to come, today.
  return `${b.nextCharge?.on === dayNow(now) ? '' : 'Nothing is charged today. '}${next ? `Your card will be charged ${next}.` : ''}`.trim()
}

const MISSED = "We couldn't take your school's payment"

/** Where an agreed plan stands, in a sentence and what follows from it. Read-only is only spoken of when the school is held to paying. */
export function agreedSummary(b: BillingDetails, now: Date): { title: string; text: string | null } {
  const by = b.lastDay ? ` by ${dayText(b.lastDay, now)} to keep working` : ''
  const again = b.can.setUpPayment
  switch (b.state) {
    case 'invited':
      return { title: `Set up payment for your school's plan${by}.`, text: null }
    case 'payment_failed':
      // Once Stripe has given up there is no plan left for a card to pay for: it is set up again.
      return { title: `${MISSED}.`, text: again ? 'Add a card to go on.' : 'Update your card, then pay what is due.' }
    case 'past_due':
      return { title: `${MISSED}. ${again ? 'Add a card' : 'Update your card and pay'}${by}.`, text: 'After that SchoolMule is read-only until it is paid. Nothing is deleted.' }
    case 'read_only':
      return {
        title: again ? "SchoolMule is read-only until payment is set up for your school's plan." : `${MISSED}, so SchoolMule is read-only. Update your card and pay to carry on.`,
        text: 'Everyone can still see everything. Nothing has been deleted.',
      }
    default: {
      const next = nextChargeWords(b, now)
      const text = b.chargePending ? `A payment is being taken now.${next ? ` The next one is ${next}.` : ''}`
        : !next ? 'Nothing more is charged.'
          : b.firstChargeOn ? `Your card will be charged ${next}.` : `Your next charge is ${next}.`
      return { title: "Your school's plan is set up.", text }
    }
  }
}

// ── The owner's schedule editor ────────────────────────────────────────────

/** One line of the schedule as it is being typed. */
export interface DraftTerm {
  id: string
  from: string
  billed: boolean
  dollars: string
  /** Billed already: shown, and sent back as it was. */
  locked?: boolean
}

export const MAX_TERMS = 24
const MAX_MONTHS_AHEAD = 60

/** A schedule that hasn't been agreed yet: one price, from next month. */
export const freshDraft = (now: Date): DraftTerm[] => [{ id: 'first', from: addMonths(thisMonth(now), 1), billed: true, dollars: '' }]

/** Five years from now: as far as the server goes. */
export const lastMonth = (now: Date): string => addMonths(thisMonth(now), MAX_MONTHS_AHEAD)

/** The months that can be picked: from `first` (this month) to five years from now. */
export function monthChoices(now: Date, first: string = thisMonth(now)): string[] {
  const last = lastMonth(now)
  const out: string[] = []
  for (let month = first; month <= last; month = addMonths(month, 1)) out.push(month)
  return out
}

/** Whether Stripe has a plan for the school, so that this month is billed or being billed. */
export const isRunning = ({ charged, plan }: Pick<ObserveSchoolBilling, 'charged' | 'plan'>): boolean => charged !== null || plan !== null

/** The first month whose price can still change. The server has the last word: it knows what was billed. */
export const firstOpenMonth = (b: Pick<ObserveSchoolBilling, 'charged' | 'plan'>, now: Date): string => (isRunning(b) ? addMonths(thisMonth(now), 1) : thisMonth(now))

/** In the order of their months, so that the first is always the earliest. */
export const inOrder = (rows: readonly DraftTerm[]): DraftTerm[] => [...rows].sort((a, b) => a.from.localeCompare(b.from))

/** As it would be typed: "75", "84.70" */
const typedPrice = (cents: number): string => (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)

/** The agreed schedule, to be edited. */
export const draftOf = (b: Pick<ObserveSchoolBilling, 'charged' | 'plan' | 'terms'>, now: Date): DraftTerm[] =>
  (b.terms ?? []).map(({ from, monthlyCents }) => ({
    id: from, from, billed: monthlyCents !== null, dollars: monthlyCents === null ? '' : typedPrice(monthlyCents), locked: from < firstOpenMonth(b, now),
  }))

/**
 * What was typed, as the server takes it, or what is wrong with it by the id of
 * its line (`all`: with the whole). In the order of the months, whatever order
 * they were added in. `first`: the first month that can still change.
 */
export function readDraft(rows: readonly DraftTerm[], { now, first }: { now: Date; first?: string }): { terms: AgreedTerm[] | null; problems: Record<string, string> } {
  const problems: Record<string, string> = {}
  const sorted = inOrder(rows)
  const last = lastMonth(now)
  const terms = sorted.map((row, i) => {
    const wrong = row.billed ? priceProblem(row.dollars) : null
    if (wrong) problems[row.id] = wrong
    if (i === 0 && !row.billed) problems[row.id] = 'The first month needs a price: billing starts with a month that is billed.'
    if (!row.locked && first && row.from < first) problems[row.id] = `${monthName(row.from)} has been billed already. Pick a later month.`
    else if (!row.locked && row.from < thisMonth(now)) problems[row.id] = 'Billing can start this month or later.'
    else if (row.from > last) problems[row.id] = `${monthName(last)} is the last month that can be set.`
    if (sorted.some((other) => other !== row && other.from === row.from)) problems[row.id] = `${monthName(row.from)} is there twice.`
    return { from: row.from, monthlyCents: row.billed ? centsFromDollars(row.dollars) : null }
  })
  if (rows.length > MAX_TERMS) problems.all = `Up to ${MAX_TERMS} lines.`
  return Object.keys(problems).length > 0 || terms.length === 0 ? { terms: null, problems } : { terms: changesOnly(terms), problems }
}

// ── In Observe's list ──────────────────────────────────────────────────────

/** "Agreed plan: $75 a month, next change July 2027" */
function agreedLine(terms: readonly AgreedTerm[], now: Date): string {
  const today = thisMonth(now)
  const current = terms.filter((t) => t.from <= today).at(-1)
  const shown = current ?? terms[0]
  const next = terms.find((t) => t.from > (current ? today : terms[0].from))
  const price = shown.monthlyCents === null ? 'not billed now' : `${formatPrice(shown.monthlyCents)} a month${current ? '' : ` from ${monthName(shown.from)}`}`
  return `Agreed plan: ${price}${next ? `, next change ${monthName(next.from)}` : ''}`
}

/** How the payments of a plan that runs stand. Only what the server's own dates say: "paid to" never names a day that is over. */
function runningWords(b: ObserveSchoolBilling, now: Date): string {
  const first = dayOf(b.firstChargeOn)
  if (!b.everPaid) return first ? `Card added, first charge on ${fullDay(first)}` : 'First payment being taken now'
  const next = b.nextCharge && fullDay(b.nextCharge.on)
  // What it paid, it paid for a plan before this one.
  if (b.paidTo && b.startedAt && new Date(b.paidTo) <= new Date(b.startedAt)) {
    if ((b.charged?.amountCents ?? 0) > 0) return 'Plan restarted, first payment being taken now'
    return `Plan restarted${next ? `, first charge on ${next}` : ''}`
  }
  const month = b.terms?.filter((t) => t.from <= thisMonth(now)).at(-1)
  if (month && month.monthlyCents === null) return next ? `Not billed this month, next charge ${next}` : 'Not billed any more'
  const paidTo = dayOf(b.paidTo)
  return `Paying${paidTo && paidTo >= dayNow(now) ? `, paid to ${dayText(paidTo, now)}` : ''}`
}

/** A school with an agreed plan in the owner's list: how the payment stands, what was agreed, and whether it is held to it. */
export function observeAgreed(b: ObserveSchoolBilling, now: Date): { label: string; tone: 'neutral' | 'good' | 'warn' | 'bad'; facts: string[] } {
  const since = dayOf(b.pastDueSince)
  const stands = {
    invited: { label: 'Card not added yet', tone: 'warn' },
    active: { label: runningWords(b, now), tone: 'good' },
    failed: { label: `Payment failed${since ? ` on ${dayText(since, now)}` : ''}`, tone: 'bad' },
    read_only: { label: 'Read-only', tone: 'bad' },
  } as const
  const held = !b.enforced ? null : b.lastDay ? `Read-only after ${dayText(b.lastDay, now)} if it doesn’t pay` : b.state === 'read_only' ? null : 'Read-only 7 days after a missed payment'
  return {
    ...(b.state === 'invited' ? stands.invited : b.state === 'read_only' ? stands.read_only : b.state === 'active' ? stands.active : stands.failed),
    facts: [
      ...(b.terms?.length ? [agreedLine(b.terms, now)] : []),
      ...(held ? [held] : []),
      `${b.students} ${b.students === 1 ? 'student' : 'students'}`,
    ],
  }
}
