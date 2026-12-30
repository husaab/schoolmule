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
import type { AgreedTerm, BillingDetails, ObserveSchoolBilling } from '@/services/types/billing'
import { CUSTOM_PRICE_RANGE, centsFromDollars, dayOf, dayText, formatPrice } from './billing'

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

/** Where the sales tax is HST. */
const HST = new Set(['ON', 'NB', 'NL', 'NS', 'PE'])

/** What goes with a price: the server says whether tax is added, and the address which one it is. Every school with an agreed plan so far is in Ontario. */
export function taxWords({ taxOn, details }: Pick<BillingDetails, 'taxOn' | 'details'>): string {
  if (!taxOn) return 'plus applicable taxes'
  const address = details?.address
  return !address || (address.country === 'CA' && HST.has(address.province ?? '')) ? 'plus HST' : 'plus tax'
}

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

/** "$75 plus HST on March 1, 2027": the next charge, both the server's; null when nothing is charged again. */
export function nextChargeWords(b: Pick<BillingDetails, 'nextCharge' | 'taxOn' | 'details'>): string | null {
  return b.nextCharge && `${formatPrice(b.nextCharge.monthlyCents)} ${taxWords(b)} on ${fullDay(b.nextCharge.on)}`
}

/** Before a card is typed in: when it is charged, and how much. Stripe's form for a card says none of it. */
export function setUpWords(b: Pick<BillingDetails, 'dueAtSetupCents' | 'nextCharge' | 'taxOn' | 'details'>): string {
  if (b.dueAtSetupCents === null) return 'Each month is charged to your card on the 1st.'
  if (b.dueAtSetupCents > 0) return `Your card is charged ${formatPrice(b.dueAtSetupCents)} ${taxWords(b)} when you add it${b.nextCharge ? `, and the next charge is on ${fullDay(b.nextCharge.on)}` : ''}.`
  const next = nextChargeWords(b)
  return `Nothing is charged today.${next ? ` Your card will be charged ${next}.` : ''}`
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
      const next = nextChargeWords(b)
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

/** The months that can be picked: from `first` (this month) to five years from now. */
export function monthChoices(now: Date, first: string = thisMonth(now)): string[] {
  const last = addMonths(thisMonth(now), MAX_MONTHS_AHEAD)
  const out: string[] = []
  for (let month = first; month <= last; month = addMonths(month, 1)) out.push(month)
  return out
}

/** Whether Stripe has a plan for the school, so that this month is billed or being billed. */
export const isRunning = ({ charged, plan }: Pick<ObserveSchoolBilling, 'charged' | 'plan'>): boolean => charged !== null || plan !== null

/** The first month whose price can still change. The server has the last word: it knows what was billed. */
export const firstOpenMonth = (b: Pick<ObserveSchoolBilling, 'charged' | 'plan'>, now: Date): string => (isRunning(b) ? addMonths(thisMonth(now), 1) : thisMonth(now))

/** The agreed schedule, to be edited. */
export const draftOf = (b: Pick<ObserveSchoolBilling, 'charged' | 'plan' | 'terms'>, now: Date): DraftTerm[] =>
  (b.terms ?? []).map(({ from, monthlyCents }) => ({
    id: from, from, billed: monthlyCents !== null, dollars: monthlyCents === null ? '' : String(monthlyCents / 100), locked: from < firstOpenMonth(b, now),
  }))

/**
 * What was typed, as the server takes it, or what is wrong with it by the id of
 * its line (`all`: with the whole). In the order of the months, whatever order
 * they were added in. `first`: the first month that can still change.
 */
export function readDraft(rows: readonly DraftTerm[], { now, first }: { now: Date; first?: string }): { terms: AgreedTerm[] | null; problems: Record<string, string> } {
  const problems: Record<string, string> = {}
  const inOrder = [...rows].sort((a, b) => a.from.localeCompare(b.from))
  const terms = inOrder.map((row, i) => {
    const cents = row.billed ? centsFromDollars(row.dollars) : null
    if (row.billed && cents === null) problems[row.id] = `Enter a monthly price ${CUSTOM_PRICE_RANGE.replace(/^From/, 'from')}.`
    if (i === 0 && !row.billed) problems[row.id] = 'The first month needs a price.'
    if (!row.locked && first && row.from < first) problems[row.id] = `${monthName(row.from)} has been billed already. Pick a later month.`
    else if (!row.locked && row.from < thisMonth(now)) problems[row.id] = 'Billing can start this month or later.'
    if (inOrder.some((other) => other !== row && other.from === row.from)) problems[row.id] = `${monthName(row.from)} is there twice.`
    return { from: row.from, monthlyCents: cents }
  })
  if (rows.length > MAX_TERMS) problems.all = `Up to ${MAX_TERMS} lines.`
  return Object.keys(problems).length > 0 || terms.length === 0 ? { terms: null, problems } : { terms, problems }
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

/** A school with an agreed plan in the owner's list: how the payment stands, what was agreed, and whether it is held to it. */
export function observeAgreed(b: ObserveSchoolBilling, now: Date): { label: string; tone: 'neutral' | 'good' | 'warn' | 'bad'; facts: string[] } {
  const paidTo = dayOf(b.paidTo)
  const since = dayOf(b.pastDueSince)
  const stands = {
    invited: { label: 'Card not added yet', tone: 'warn' },
    active: { label: b.everPaid ? `Paying${paidTo ? `, paid to ${dayText(paidTo, now)}` : ''}` : 'Card added', tone: 'good' },
    failed: { label: `Payment failed${since ? ` on ${dayText(since, now)}` : ''}`, tone: 'bad' },
    read_only: { label: 'Read-only', tone: 'bad' },
  } as const
  const held = !b.enforced ? null : b.lastDay ? `Read-only after ${dayText(b.lastDay, now)} if it doesn’t pay` : b.state === 'read_only' ? null : 'Read-only 7 days after a missed payment'
  return {
    ...(b.state === 'invited' ? stands.invited : b.state === 'read_only' ? stands.read_only : b.state === 'active' ? stands.active : stands.failed),
    facts: [
      ...(b.terms?.length ? [agreedLine(b.terms, now)] : []),
      ...(b.state === 'active' && !b.everPaid && b.nextCharge ? [`First charge on ${fullDay(b.nextCharge.on)}`] : []),
      ...(held ? [held] : []),
      `${b.students} ${b.students === 1 ? 'student' : 'students'}`,
    ],
  }
}
