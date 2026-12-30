import { describe, expect, it } from 'vitest'
import type { AgreedTerm, BillingDetails, ObserveSchoolBilling } from '@/services/types/billing'
import {
  addMonths, agreedSummary, draftOf, freshDraft, monthChoices, monthName, nextChargeWords, observeAgreed, readDraft, setUpWords, taxWords, termsInWords, thisMonth, type DraftTerm,
} from './agreedPlan'

const HST = 'plus HST'
const in_ = (month: string) => new Date(`${month}-10T15:00:00.000Z`)
/** The first school it was made for: $75, two months of nothing, then $150. */
const TERMS: AgreedTerm[] = [{ from: '2027-01', monthlyCents: 7_500 }, { from: '2027-07', monthlyCents: null }, { from: '2027-09', monthlyCents: 15_000 }]
const say = (terms: AgreedTerm[], month = '2026-12', tax = HST) => termsInWords(terms, in_(month), tax)

it('months are counted on the calendar, and today’s is the school’s', () => {
  expect([addMonths('2027-01', 1), addMonths('2027-12', 1), addMonths('2027-01', -1), addMonths('2027-05', 20)]).toEqual(['2027-02', '2028-01', '2026-12', '2029-01'])
  expect(monthName('2027-01')).toBe('January 2027')
  // Already January in UTC, still December in Toronto.
  expect(thisMonth(new Date('2027-01-01T03:00:00.000Z'))).toBe('2026-12')
})

describe('the terms in words', () => {
  it('before they start, while they run, and as months go by', () => {
    expect(say(TERMS)).toBe('$75 a month plus HST from January to June 2027. Not billed in July and August 2027. $150 a month from September 2027.')
    expect(say(TERMS, '2027-01')).toBe('$75 a month plus HST until June 2027. Not billed in July and August 2027. $150 a month from September 2027.')
    expect(say(TERMS, '2027-06')).toBe(say(TERMS, '2027-01'))
    expect(say(TERMS, '2027-07')).toBe('Not billed in July and August 2027. $150 a month plus HST from September 2027.')
    expect(say(TERMS, '2027-08')).toBe('Not billed in August 2027. $150 a month plus HST from September 2027.')
    expect(say(TERMS, '2027-09')).toBe('$150 a month plus HST.')
    expect(say(TERMS, '2028-05')).toBe('$150 a month plus HST.')
  })

  it('one price, and one change', () => {
    expect(say([{ from: '2027-01', monthlyCents: 7_500 }])).toBe('$75 a month plus HST from January 2027.')
    expect(say([{ from: '2027-01', monthlyCents: 7_500 }], '2027-03')).toBe('$75 a month plus HST.')
    expect(say([{ from: '2027-01', monthlyCents: 7_550 }, { from: '2028-01', monthlyCents: 16_000 }], '2027-03')).toBe('$75.50 a month plus HST until December 2027. $160 a month from January 2028.')
  })

  it('a single month, a run of months, one across a year, and one that doesn’t end', () => {
    const with_ = (from: string, back?: string) => say([{ from: '2027-01', monthlyCents: 7_500 }, { from, monthlyCents: null }, ...(back ? [{ from: back, monthlyCents: 9_000 }] : [])], '2027-01').split('. ')[1].replace(/\.$/, '')
    expect(with_('2027-07', '2027-08')).toBe('Not billed in July 2027')
    expect(with_('2027-07', '2027-10')).toBe('Not billed from July to September 2027')
    expect(with_('2027-12', '2028-02')).toBe('Not billed in December 2027 and January 2028')
    expect(with_('2027-11', '2028-03')).toBe('Not billed from November 2027 to February 2028')
    expect(with_('2027-07')).toBe('Not billed from July 2027 on')
    expect(say([{ from: '2027-01', monthlyCents: 7_500 }, { from: '2027-02', monthlyCents: 9_000 }])).toBe('$75 plus HST for January 2027. $90 a month from February 2027.')
    expect(say([{ from: '2027-01', monthlyCents: 7_500 }, { from: '2027-07', monthlyCents: null }], '2027-11')).toBe('Not billed from now on.')
  })

  it('which tax: HST only where the server adds tax and the school is where HST is', () => {
    const at = (taxOn: boolean, province: string | null, country = 'CA') => taxWords({ taxOn, details: province === null ? null : { name: null, email: null, address: { line1: 'x', line2: null, city: 'x', province, postalCode: 'x', country } } })
    expect([at(true, 'ON'), at(true, null), at(true, 'NS')]).toEqual(['plus HST', 'plus HST', 'plus HST'])
    expect([at(true, 'AB'), at(true, 'NY', 'US')]).toEqual(['plus tax', 'plus tax'])
    expect([at(false, 'ON'), at(false, null)]).toEqual(['plus applicable taxes', 'plus applicable taxes'])
    expect(say(TERMS, '2027-09', 'plus applicable taxes')).toBe('$150 a month plus applicable taxes.')
  })
})

const CAN = { setUpPayment: false, choosePlan: false, changePlan: false, cancel: false, resume: false, updateCard: true, payNow: false, editDetails: true }
const school = (over: Partial<BillingDetails> = {}): BillingDetails => ({
  enabled: true, state: 'active', plan: 'custom', interval: 'month', charged: { amountCents: 7_500, interval: 'month', discountNote: null }, until: null, lastDay: null, daysLeft: null, readOnlyFrom: null, ending: false,
  firstChargeOn: null, cancelledBeforeStart: false, chooseAgainFrom: null, trialEndsAt: null, graceEndsAt: null, currentPeriodEnd: '2027-03-01T14:00:00.000Z', cancelAtPeriodEnd: false, pastDueSince: null, students: 99,
  recommendedPlan: null, overPlan: false, customMonthlyCents: null, plans: [], taxNote: 'x', publishableKey: 'pk_test_x', taxOn: true, paymentMethod: null, openInvoice: null, details: null, creditCents: 0, stripeAnswered: true,
  cancelEnds: null, can: CAN, ownerSet: true, terms: TERMS, nextCharge: { on: '2027-03-01', monthlyCents: 7_500 }, dueAtSetupCents: null, enforced: false, ...over,
})
const invited = (over: Partial<BillingDetails> = {}) => school({ state: 'invited', plan: null, interval: null, charged: null, currentPeriodEnd: null, nextCharge: { on: '2027-01-01', monthlyCents: 7_500 }, dueAtSetupCents: 0, can: { ...CAN, setUpPayment: true, updateCard: false }, ...over })

describe('what the school reads', () => {
  it('without a card: when it is charged, and how much, before it is typed in', () => {
    expect(setUpWords(invited())).toBe('Nothing is charged today. Your card will be charged $75 plus HST on January 1, 2027.')
    // In a month that is billed: that whole month at once.
    expect(setUpWords(invited({ dueAtSetupCents: 7_500, nextCharge: { on: '2027-03-01', monthlyCents: 7_500 } }))).toBe('Your card is charged $75 plus HST when you add it, and the next charge is on March 1, 2027.')
    expect(setUpWords(invited({ dueAtSetupCents: 7_500, nextCharge: null }))).toBe('Your card is charged $75 plus HST when you add it.')
    // Not known: it says nothing it doesn't know.
    expect(setUpWords(invited({ dueAtSetupCents: null }))).toBe('Each month is charged to your card on the 1st.')
  })

  it('and after it: the next charge', () => {
    expect(nextChargeWords(school())).toBe('$75 plus HST on March 1, 2027')
    expect(nextChargeWords(school({ nextCharge: null }))).toBeNull()
  })

  it('a title and a line for each state, and nothing about read-only unless it is held to paying', () => {
    const said = (b: BillingDetails, month = '2027-02') => agreedSummary(b, in_(month))
    expect(said(invited(), '2026-12').title).toBe("Set up payment for your school's plan.")
    expect(said(school())).toEqual({ title: "Your school's plan is set up.", text: 'Your next charge is $75 plus HST on March 1, 2027.' })
    // The first one is still to come, as before January or in a summer that isn't billed.
    expect(said(school({ firstChargeOn: '2027-01-01T14:00:00.000Z', nextCharge: { on: '2027-01-01', monthlyCents: 7_500 } }), '2026-12').text).toBe('Your card will be charged $75 plus HST on January 1, 2027.')
    expect(said(school({ chargePending: true })).text).toBe('A payment is being taken now. The next one is $75 plus HST on March 1, 2027.')
    expect(said(school({ nextCharge: null })).text).toBe('Nothing more is charged.')
    expect(said(school({ state: 'payment_failed' }))).toEqual({ title: "We couldn't take your school's payment.", text: 'Update your card, then pay what is due.' })
    // Stripe gave up: there is no plan for a card to pay for, so it is set up again.
    expect(said(school({ state: 'payment_failed', can: { ...CAN, setUpPayment: true, updateCard: false } })).text).toBe('Add a card to go on.')
    for (const b of [invited(), school(), school({ state: 'payment_failed' })]) expect(JSON.stringify(said(b))).not.toMatch(/read-only|keep working|by January/)

    expect(said(invited({ enforced: true, lastDay: '2027-02-17' })).title).toBe("Set up payment for your school's plan by February 17 to keep working.")
    expect(said(school({ enforced: true, state: 'past_due', lastDay: '2027-02-17' })).title).toBe("We couldn't take your school's payment. Update your card and pay by February 17 to keep working.")
    expect(said(school({ enforced: true, state: 'read_only', can: { ...CAN, setUpPayment: true } })).title).toBe("SchoolMule is read-only until payment is set up for your school's plan.")
    expect(said(school({ enforced: true, state: 'read_only' })).title).toBe("We couldn't take your school's payment, so SchoolMule is read-only. Update your card and pay to carry on.")
  })
})

describe('the owner’s schedule editor', () => {
  const NOW = in_('2026-12')
  const row = (from: string, dollars: string | null, id = from): DraftTerm => ({ id, from, billed: dollars !== null, dollars: dollars ?? '' })
  const read = (rows: DraftTerm[], options = {}) => readDraft(rows, { now: NOW, ...options })

  it('starts from next month', () => {
    expect(freshDraft(NOW)).toEqual([{ id: 'first', from: '2027-01', billed: true, dollars: '' }])
    expect(freshDraft(in_('2027-02'))[0].from).toBe('2027-03')
    expect(monthChoices(NOW).slice(0, 2)).toEqual(['2026-12', '2027-01'])
    expect(monthChoices(NOW)).toHaveLength(61)
    expect(monthChoices(NOW, '2027-06')[0]).toBe('2027-06')
  })

  it('reads the agreed schedule', () => {
    expect(read([row('2027-01', '75'), row('2027-07', null), row('2027-09', ' $1,50.00 '.replace(',', ''))])).toEqual({ terms: TERMS, problems: {} })
  })

  it('keeps the months in order by itself, and says when two are the same', () => {
    const rows = [row('2027-01', '75'), row('2027-09', '150'), row('2027-07', null)]
    expect(read(rows).terms).toEqual(TERMS)
    const twice = read([row('2027-01', '75'), row('2027-07', null, 'a'), row('2027-07', '80', 'b')])
    expect(twice.terms).toBeNull()
    expect(twice.problems).toEqual({ a: 'July 2027 is there twice.', b: 'July 2027 is there twice.' })
  })

  it('the same bounds as a custom price, and what is wrong by its row', () => {
    for (const bad of ['', '0', '0.99', '80000.01', 'abc', '-5', '75.555']) expect(read([row('2027-01', bad)]).problems, bad).toEqual({ '2027-01': 'Enter a monthly price from $1 to $80,000.' })
    for (const good of ['1', '80000', '75.5', '$75']) expect(read([row('2027-01', good)]).terms, good).not.toBeNull()
  })

  it('the first month needs a price and can’t be over; up to twenty-four lines', () => {
    expect(read([row('2027-01', null)]).problems).toEqual({ '2027-01': 'The first month needs a price.' })
    // Earlier than the price that is meant to be first.
    expect(read([row('2027-03', '75'), row('2027-01', null)]).problems).toEqual({ '2027-01': 'The first month needs a price.' })
    expect(read([row('2026-11', '75')]).problems).toEqual({ '2026-11': 'Billing can start this month or later.' })
    const many = Array.from({ length: 25 }, (_, i) => row(addMonths('2027-01', i), String(70 + i)))
    expect(read(many.slice(0, 24)).terms).toHaveLength(24)
    expect(read(many)).toMatchObject({ terms: null, problems: { all: 'Up to 24 lines.' } })
  })

  it('once it is billed: what is behind is locked, sent back as it was, and only what is to come can change', () => {
    const billing = { terms: TERMS, charged: { amountCents: 7_500, interval: 'month', discountNote: null }, plan: 'custom' } as const
    const rows = draftOf(billing, in_('2027-05'))
    expect(rows.map((r) => [r.from, r.locked])).toEqual([['2027-01', true], ['2027-07', false], ['2027-09', false]])
    // Before there is a card nothing was billed: this month's price can still change.
    expect(draftOf({ terms: TERMS, charged: null, plan: null }, in_('2027-01'))[0].locked).toBe(false)
    expect(draftOf({ terms: TERMS, charged: null, plan: null }, in_('2027-02'))[0].locked).toBe(true)

    const later = { now: in_('2027-05'), first: '2027-06' }
    expect(readDraft(rows, later).terms).toEqual(TERMS)
    expect(readDraft([...rows, row('2028-01', '160')], later).terms?.at(-1)).toEqual({ from: '2028-01', monthlyCents: 16_000 })
    expect(readDraft([...rows, row('2027-05', '80')], later).problems).toEqual({ '2027-05': 'May 2027 has been billed already. Pick a later month.' })
  })
})

describe('in Observe', () => {
  const billing: ObserveSchoolBilling = {
    state: 'invited', lastDay: null, readOnlyFrom: null, firstChargeOn: null, plan: null, interval: null, charged: null, everPaid: false, paidTo: null, currentPeriodEnd: null, pastDueSince: null, trialEndsAt: null,
    customMonthlyCents: null, exempt: false, students: 99, ownerSet: true, startedAt: '2026-12-10T15:00:00.000Z', terms: TERMS, nextCharge: { on: '2027-01-01', monthlyCents: 7_500 }, enforced: false,
  }
  const seen = (over: Partial<ObserveSchoolBilling>, month = '2026-12') => observeAgreed({ ...billing, ...over }, in_(month))

  it('what was agreed, and the next change', () => {
    const agreed = (month: string) => seen({}, month).facts[0]
    expect(agreed('2026-12')).toBe('Agreed plan: $75 a month from January 2027, next change July 2027')
    expect(agreed('2027-02')).toBe('Agreed plan: $75 a month, next change July 2027')
    expect(agreed('2027-07')).toBe('Agreed plan: not billed now, next change September 2027')
    expect(agreed('2027-10')).toBe('Agreed plan: $150 a month')
  })

  it('and how the payment stands', () => {
    expect(seen({})).toMatchObject({ label: 'Card not added yet', tone: 'warn' })
    expect(seen({ state: 'active' })).toMatchObject({ label: 'Card added', tone: 'good' })
    expect(seen({ state: 'active' }).facts).toContain('First charge on January 1, 2027')
    expect(seen({ state: 'active', everPaid: true, paidTo: '2027-03-01T14:00:00.000Z' }, '2027-02')).toMatchObject({ label: 'Paying, paid to March 1', tone: 'good' })
    expect(seen({ state: 'payment_failed', pastDueSince: '2027-03-01T15:00:00.000Z' }, '2027-03')).toMatchObject({ label: 'Payment failed on March 1', tone: 'bad' })
    for (const state of ['invited', 'active', 'payment_failed'] as const) expect(JSON.stringify(seen({ state }))).not.toMatch(/read-only/i)
  })

  it('held to paying: until when, and that it is', () => {
    expect(seen({ enforced: true, lastDay: '2027-01-08' }).facts).toContain('Read-only after January 8 if it doesn’t pay')
    expect(seen({ enforced: true, state: 'active' }).facts).toContain('Read-only 7 days after a missed payment')
    expect(seen({ enforced: true, state: 'read_only' })).toMatchObject({ label: 'Read-only', tone: 'bad' })
  })
})
