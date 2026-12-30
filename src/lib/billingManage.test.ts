import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/apiClient'
import type { BillingDetails, BillingInvoice, PlanPreview } from '@/services/types/billing'
import { PLANS } from './billing'
import {
  billingFailure, billingSections, cancelWords, cardWords, changeOptions, dueWords, formatAmount, invoiceRow, isCurrentChoice, minutesText, newAmounts, previewRows, previewWords, type BillingPress,
} from './billingManage'

const NOW = new Date('2027-01-23T15:00:00.000Z')
const iso = (day: string) => `${day}T15:00:00.000Z`
const CAN = { choosePlan: false, changePlan: true, cancel: true, resume: false, updateCard: true, payNow: false, editDetails: true }
const NOTHING_CAN = { choosePlan: true, changePlan: false, cancel: false, resume: false, updateCard: false, payNow: false, editDetails: false }

/** A school that pays for Medium by the month. */
const paying = (over: Partial<BillingDetails> = {}): BillingDetails => ({
  enabled: true, state: 'active', plan: 'medium', interval: 'month', charged: { amountCents: 17_900, interval: 'month', discountNote: null },
  until: null, lastDay: null, daysLeft: null, trialEndsAt: '2026-12-21T04:59:59.999Z', graceEndsAt: '2026-12-28T04:59:59.999Z', readOnlyFrom: null,
  currentPeriodEnd: iso('2027-02-20'), cancelAtPeriodEnd: false, ending: false, firstChargeOn: null, cancelledBeforeStart: false, chooseAgainFrom: null,
  pastDueSince: null, students: 132, recommendedPlan: 'medium', overPlan: false, customMonthlyCents: null,
  plans: [...PLANS.map((p) => ({ ...p })), { key: 'custom', name: 'Custom', minStudents: 301, maxStudents: null, monthlyCents: null, annualCents: null }], taxNote: null,
  publishableKey: 'pk_test_x', taxOn: true, paymentMethod: { brand: 'visa', last4: '4242', expMonth: 4, expYear: 2030 }, openInvoice: null,
  details: { name: 'Maple Grove Academy', email: 'office@example.test', address: null }, creditCents: 0, stripeAnswered: true, cancelEnds: 'period_end', can: CAN, ...over,
})
const trial = (over: Partial<BillingDetails> = {}): BillingDetails => paying({
  state: 'trial', plan: null, interval: null, charged: null, lastDay: '2027-02-06', trialEndsAt: '2027-02-07T04:59:59.999Z', currentPeriodEnd: null,
  paymentMethod: null, details: null, cancelEnds: null, can: NOTHING_CAN, ...over,
})
const chosen = (over: Partial<BillingDetails> = {}) => paying({ firstChargeOn: '2027-02-07T04:59:59.000Z', currentPeriodEnd: '2027-02-07T04:59:59.000Z', trialEndsAt: '2027-02-07T04:59:59.999Z', cancelEnds: 'now', ...over })
const owes = (over: Partial<BillingDetails> = {}) => paying({
  state: 'past_due', lastDay: '2027-01-27', pastDueSince: iso('2027-01-20'), openInvoice: { amountCents: 20_227, dueOn: iso('2027-01-20'), hostedPayable: true },
  cancelEnds: 'now', can: { ...CAN, changePlan: false, payNow: true }, ...over,
})

it('amounts show their cents, always', () => {
  expect([20_227, 17_900, 0, -5_000, 275_000].map(formatAmount)).toEqual(['$202.27', '$179.00', '$0.00', '-$50.00', '$2,750.00'])
})

describe('which parts of the page show', () => {
  const shown = (b: BillingDetails) => Object.entries(billingSections(b)).filter(([, on]) => on).map(([name]) => name).sort()

  it('a school without a plan chooses one, and nothing else is there', () => {
    expect(shown(trial())).toEqual(['choose'])
    // It looked at the payment form once, so Stripe knows it. There is still nothing to manage.
    expect(shown(trial({ can: { ...NOTHING_CAN, editDetails: true }, details: { name: 'x', email: 'y', address: null } }))).toEqual(['choose'])
  })

  it('one with a plan manages it', () => {
    expect(shown(paying())).toEqual(['card', 'details', 'invoices', 'plan'])
    expect(shown(chosen())).toEqual(['card', 'details', 'invoices', 'plan'])
    expect(shown(paying({ ending: true, lastDay: '2027-02-20', can: { ...CAN, changePlan: false, cancel: false, resume: true } }))).toEqual(['card', 'details', 'invoices', 'plan'])
  })

  it('one that owes sees what is due first', () => {
    expect(shown(owes())).toEqual(['card', 'details', 'due', 'invoices', 'plan'])
    expect(shown(owes({ state: 'read_only', lastDay: null }))).toEqual(['card', 'details', 'due', 'invoices', 'plan'])
  })

  it('one whose plan ended before it started was never charged: only the plans', () => {
    const over = { plan: null, interval: null, charged: null, currentPeriodEnd: iso('2027-02-06'), can: { ...NOTHING_CAN, editDetails: true }, details: { name: 'x', email: 'y', address: null } }
    expect(shown(trial(over))).toEqual(['choose'])
    expect(shown(trial({ ...over, state: 'grace' }))).toEqual(['choose'])
  })

  it('one whose plan has ended chooses again, and still has its invoices', () => {
    expect(shown(paying({ state: 'read_only', plan: null, interval: null, charged: null, can: { ...NOTHING_CAN, editDetails: true } }))).toEqual(['choose', 'details', 'invoices'])
  })
})

describe('the card', () => {
  it('is its name, last four and expiry', () => {
    expect(cardWords({ brand: 'visa', last4: '4242', expMonth: 4, expYear: 2030 }, NOW)).toEqual({ name: 'Visa ending in 4242', expiry: 'Expires 04/2030', expired: false })
    expect(['mastercard', 'amex', 'unionpay', 'eftpos_au', ''].map((brand) => cardWords({ brand, last4: '0005', expMonth: 12, expYear: 2028 }, NOW).name))
      .toEqual(['Mastercard ending in 0005', 'American Express ending in 0005', 'UnionPay ending in 0005', 'Card ending in 0005', 'Card ending in 0005'])
  })

  it('works to the end of its month, at the school', () => {
    const until = (expMonth: number, expYear: number, now = NOW) => cardWords({ brand: 'visa', last4: '4242', expMonth, expYear }, now)
    expect(until(1, 2027).expired).toBe(false)
    expect(until(12, 2026)).toMatchObject({ expired: true, expiry: 'Expired 12/2026' })
    // Already February in UTC, still January in Toronto.
    expect(until(1, 2027, new Date('2027-02-01T03:00:00.000Z')).expired).toBe(false)
    expect(until(1, 2027, new Date('2027-02-01T05:30:00.000Z')).expired).toBe(true)
  })
})

describe('changing the plan', () => {
  const up: PlanPreview = {
    plan: 'large', interval: 'month', dueTodayCents: 10_453, taxTodayCents: 1_203, creditUsedCents: 0, creditCents: 0, nextChargeCents: 31_075, nextChargeOn: iso('2027-02-20'), prorationDate: 1_800_000_000,
    lines: [{ description: 'Unused time on Medium plan after 23 Jan 2027', amountCents: -17_300 }, { description: 'Remaining time on Large plan after 23 Jan 2027', amountCents: 26_550 }],
  }
  const said = (preview: Partial<PlanPreview>, b = paying()) => previewWords({ ...up, ...preview }, b, NOW)

  it('says what is paid today, and from when what', () => {
    expect(said({})).toEqual({ today: 'Today you pay $104.53, including $12.03 tax.', next: 'From February 20, $310.75 a month, including any tax.' })
    expect(said({ interval: 'year', nextChargeCents: 310_750, nextChargeOn: iso('2028-01-23') }).next).toBe('From January 23, 2028, $3,107.50 a year, including any tax.')
    // No tax is taken on this server, so none is spoken of.
    expect(said({ taxTodayCents: 0, dueTodayCents: 9_250, nextChargeCents: 27_500 }, paying({ taxOn: false }))).toEqual({ today: 'Today you pay $92.50.', next: 'From February 20, $275.00 a month.' })
  })

  it('a cheaper plan leaves credit, and it is never called a refund', () => {
    expect(said({ plan: 'small', dueTodayCents: 0, creditCents: 10_000, nextChargeCents: 0 })).toEqual({
      today: 'You pay nothing today. You have $100.00 of credit left, which comes off your next charges.', next: 'It covers your next charge, on February 20.',
    })
    expect(said({ plan: 'small', dueTodayCents: 0, creditCents: 5_000, nextChargeCents: 3_927 }).next).toBe('Your next charge is $39.27 on February 20, after that credit.')
    // Credit from before pays for today.
    expect(said({ dueTodayCents: 0, creditUsedCents: 10_453, creditCents: 0 }).today).toBe('You pay nothing today: your credit covers it.')
  })

  it('in the free trial nothing is due today', () => {
    expect(said({ dueTodayCents: 0, taxTodayCents: 0, lines: [], nextChargeOn: '2027-02-07T04:59:59.000Z' }, chosen())).toEqual({
      today: 'You pay nothing today.', next: 'Your first charge is $310.75 on February 6, including any tax.',
    })
  })

  it('with a discount the next charge may not be the one after it, so it is only that', () => {
    expect(said({}, paying({ charged: { amountCents: 17_900, interval: 'month', discountNote: '20% off for 3 months' } })).next).toBe('Your next charge is $310.75 on February 20, including any tax.')
  })

  it('says no day it doesn’t know', () => {
    expect(said({ nextChargeOn: null }).next).toBe('After that, $310.75 a month, including any tax.')
    for (const b of [paying(), chosen(), paying({ taxOn: false })]) for (const creditCents of [0, 500]) {
      const { today, next } = said({ nextChargeOn: null, creditCents }, b)
      expect(`${today} ${next}`).not.toMatch(/null|undefined|Invalid|NaN|—/)
    }
  })

  it('lists what it is made of, in the server’s own amounts', () => {
    expect(previewRows(up)).toEqual([
      { label: 'Unused time on Medium plan after 23 Jan 2027', amount: '-$173.00' }, { label: 'Remaining time on Large plan after 23 Jan 2027', amount: '$265.50' },
      { label: 'Tax', amount: '$12.03' }, { label: 'Due today', amount: '$104.53', total: true },
    ])
    expect(previewRows({ ...up, creditUsedCents: 1_000, dueTodayCents: 9_453 }).slice(-2)).toEqual([{ label: 'From your credit', amount: '-$10.00' }, { label: 'Due today', amount: '$94.53', total: true }])
    // A cheaper plan: where the rest went, so that the list adds up.
    expect(previewRows({ ...up, taxTodayCents: -2_548, dueTodayCents: 0, creditCents: 22_148 }).slice(-3)).toEqual([
      { label: 'Tax', amount: '-$25.48' }, { label: 'Due today', amount: '$0.00', total: true }, { label: 'Credit left after this', amount: '$221.48' },
    ])
    expect(previewRows({ ...up, lines: [], taxTodayCents: 0, dueTodayCents: 0 })).toEqual([])
    expect(previewRows({ ...up, lines: [{ description: null, amountCents: 500 }] })[0].label).toBe('Change of plan')
  })

  it('offers the plans that have a price, and knows the one it is on', () => {
    expect(changeOptions(paying()).map((p) => p.key)).toEqual(['small', 'medium', 'large'])
    const own = paying({ customMonthlyCents: 42_000, plans: paying().plans.map((p) => (p.key === 'custom' ? { ...p, monthlyCents: 42_000, annualCents: 420_000 } : p)) })
    expect(changeOptions(own).map((p) => p.key)).toEqual(['small', 'medium', 'large', 'custom'])
    expect(isCurrentChoice(own, 'medium', 'month')).toBe(true)
    expect(isCurrentChoice(own, 'medium', 'year')).toBe(false)
    expect(isCurrentChoice(own, 'large', 'month')).toBe(false)
    // A new price of its own is a change, though the plan has the same name.
    const custom = { ...own, plan: 'custom' as const, charged: { amountCents: 42_000, interval: 'month' as const, discountNote: null } }
    expect(isCurrentChoice(custom, 'custom', 'month')).toBe(true)
    expect(isCurrentChoice({ ...custom, charged: { ...custom.charged, amountCents: 38_000 } }, 'custom', 'month')).toBe(false)
  })

  it('takes the new amounts from a refusal, and nothing else', () => {
    const err = new ApiError('x', { status: 409, code: 'PRICE_CHANGED', data: { preview: up } })
    expect(newAmounts(err)).toEqual(up)
    for (const other of [new ApiError('x', { status: 409, code: 'SAME_PLAN', data: { preview: up } }), new ApiError('x', { status: 409, code: 'PRICE_CHANGED' }), new Error('x'), null]) expect(newAmounts(other)).toBeNull()
  })
})

describe('cancelling, before it is confirmed', () => {
  it('a plan that is paid for runs to its end', () => {
    expect(cancelWords(paying(), NOW)).toEqual({
      text: 'Your plan is paid through February 20, and everything works as it does now until then. After that SchoolMule is read-only until you choose a plan.',
      points: ['Your card isn’t charged again.', 'Nothing is deleted.', 'You can change your mind until February 20.'],
    })
    // Trial days given since go on after it: the page says until when, once it is done.
    expect(cancelWords(paying({ trialEndsAt: '2027-03-10T04:59:59.999Z' }), NOW).text).toBe('Your plan is paid through February 20, and everything works as it does now until then.')
  })

  it('one that hasn’t started ends at once, and the trial goes on', () => {
    expect(cancelWords(chosen(), NOW)).toEqual({
      text: 'Your plan hasn’t started, so it ends now. Your free trial goes on through February 6, and you can choose another plan at any time.',
      points: ['Your card isn’t charged.', 'Nothing is deleted.'],
    })
    expect(cancelWords(chosen({ firstChargeOn: null, trialEndsAt: '2027-01-23T04:59:59.999Z' }), NOW).text).toBe('Your plan hasn’t started, so it ends now. You can choose another plan at any time.')
  })

  it('one that owes ends at once, and keeps the days it was told', () => {
    expect(cancelWords(owes(), NOW)).toEqual({
      text: 'Your last payment didn’t go through, so your plan ends now. SchoolMule works through January 27, then becomes read-only until you choose a plan.',
      points: ['We stop trying your card for the $202.27 that is due.', 'Nothing is deleted.'],
    })
    expect(cancelWords(owes({ state: 'read_only', lastDay: null }), NOW).text).toBe('Your last payment didn’t go through, so your plan ends now. SchoolMule stays read-only until you choose a plan.')
  })

  it('has no dash, and no day that isn’t there', () => {
    for (const b of [paying({ currentPeriodEnd: null }), chosen({ trialEndsAt: null }), owes({ lastDay: null, openInvoice: null })]) {
      const { text, points } = cancelWords(b, NOW)
      expect([text, ...points].join(' ')).not.toMatch(/null|undefined|Invalid|NaN|—/)
    }
  })
})

describe('what is due', () => {
  it('says how much, and which card is tried', () => {
    expect(dueWords(owes(), NOW)).toEqual({ title: '$202.27 is due', text: 'Pay now tries your Visa ending in 4242.' })
    expect(dueWords(owes({ paymentMethod: null }), NOW).text).toBe('Add a card first, then pay.')
    expect(dueWords(owes({ paymentMethod: { brand: 'visa', last4: '4242', expMonth: 1, expYear: 2026 } }), NOW).text).toBe('Your Visa ending in 4242 has expired. Update your card, then pay.')
  })
})

describe('an invoice', () => {
  const invoice: BillingInvoice = { number: 'A1-0002', date: iso('2027-01-20'), amountCents: 20_227, chargedCents: 20_227, status: 'paid', pdfUrl: 'https://pay.stripe.test/i.pdf', receiptUrl: 'https://pay.stripe.test/r' }
  const row = (over: Partial<BillingInvoice> = {}) => invoiceRow({ ...invoice, ...over })

  it('is its day, amount, status and files', () => {
    expect(row()).toEqual({ date: 'January 20, 2027', number: 'A1-0002', amount: '$202.27', note: null, status: 'Paid', tone: 'good', pdfUrl: invoice.pdfUrl, receiptUrl: invoice.receiptUrl })
    expect(row({ status: 'unpaid', chargedCents: 0, receiptUrl: null })).toMatchObject({ status: 'Unpaid', tone: 'bad', note: null, receiptUrl: null })
    expect(row({ status: 'void', chargedCents: 0 })).toMatchObject({ status: 'Cancelled', tone: 'neutral', note: null })
    // The day at the school: still the 19th there.
    expect(row({ date: '2027-01-20T03:00:00.000Z' }).date).toBe('January 19, 2027')
  })

  it('says what credit did', () => {
    expect(row({ chargedCents: 15_227 }).note).toBe('$152.27 went to your card. Your credit paid the rest.')
    expect(row({ chargedCents: 0 }).note).toBe('Your credit paid for it.')
    expect(row({ amountCents: -5_000, chargedCents: 0 })).toMatchObject({ amount: '$50.00', status: 'Credit', tone: 'neutral', note: 'Comes off your next charges.' })
  })

  it('opens only a secure address', () => {
    expect(row({ pdfUrl: 'javascript:alert(1)', receiptUrl: 'http://x.test' })).toMatchObject({ pdfUrl: null, receiptUrl: null })
    expect(row({ number: null, date: null })).toMatchObject({ number: '', date: '' })
  })
})

describe('when a press comes to nothing', () => {
  const refused = (code: string, status = 409, message = 'The server’s words.', data: unknown = null) => new ApiError(message, { status, code, data })
  const ALL: BillingPress[] = ['pay', 'card', 'save-card', 'pay-now', 'preview', 'change', 'cancel', 'keep', 'start-over', 'details', 'invoices']
  const CODES = [
    ['BAD_INPUT', 400], ['ADDRESS_NOT_FOUND', 400], ['CUSTOM_PRICE_NEEDED', 400], ['CARD_DECLINED', 402], ['SCHOOL_NOT_FOUND', 404], ['BILLING_NOT_NEEDED', 409], ['ALREADY_SUBSCRIBED', 409], ['CHECKOUT_BUSY', 409],
    ['NO_SUBSCRIPTION', 409], ['CHANGED', 409], ['NO_NEW_CARD', 409], ['NO_CARD', 409], ['SAME_PLAN', 409], ['PLAN_ENDING', 409], ['PAYMENT_DUE', 409], ['ADDRESS_NEEDED', 409], ['PRICE_CHANGED', 409], ['NOT_CANCELLED', 409],
    ['NO_CUSTOMER', 409], ['TOO_MANY_TRIES', 429], ['STRIPE_UNAVAILABLE', 502], ['BILLING_NOT_READY', 503], ['SERVER_ERROR', 500],
  ] as const

  it('every refusal has words for every button', () => {
    for (const press of ALL) for (const [code, status] of CODES) {
      const { text } = billingFailure(refused(code, status), press)
      expect(text.length, `${press} ${code}`).toBeGreaterThan(12)
      expect(text, `${press} ${code}`).not.toMatch(/undefined|null|Stripe|—|Manage billing/)
    }
  })

  it('the server’s own words where they say more: what the bank said, or who is in the way', () => {
    for (const code of ['CARD_DECLINED', 'CHECKOUT_BUSY', 'PRICE_CHANGED', 'ADDRESS_NOT_FOUND', 'BAD_INPUT', 'NO_NEW_CARD', 'SAME_PLAN', 'PLAN_ENDING', 'PAYMENT_DUE']) expect(billingFailure(refused(code), 'change').text, code).toBe('The server’s words.')
  })

  it('sends them to what fixes it', () => {
    expect(billingFailure(refused('CARD_DECLINED', 402), 'pay-now').fix).toBe('card')
    expect(billingFailure(refused('NO_CARD'), 'change').fix).toBe('card')
    expect(billingFailure(refused('ADDRESS_NEEDED'), 'preview').fix).toBe('details')
    expect(billingFailure(refused('CHECKOUT_BUSY'), 'pay').fix).toBeNull()
  })

  it('reads the page again when it shows something that isn’t so any more', () => {
    for (const code of ['ALREADY_SUBSCRIBED', 'CHANGED', 'NOT_CANCELLED', 'NO_SUBSCRIPTION', 'PAYMENT_DUE', 'PLAN_ENDING', 'SAME_PLAN', 'BILLING_NOT_NEEDED']) expect(billingFailure(refused(code), 'cancel').stale, code).toBe(true)
    for (const code of ['CARD_DECLINED', 'CHECKOUT_BUSY', 'BAD_INPUT', 'PRICE_CHANGED', 'TOO_MANY_TRIES']) expect(billingFailure(refused(code), 'cancel').stale, code).toBe(false)
    expect(billingFailure(refused('ALREADY_SUBSCRIBED'), 'pay').text).toBe('Your school already has a plan. You can change it on this page.')
  })

  it('never says nothing was charged when it can’t know', () => {
    for (const press of ['pay-now', 'change'] as const) for (const err of [new TypeError('Failed to fetch'), refused('STRIPE_UNAVAILABLE', 502, 'nothing was changed'), refused('SERVER_ERROR', 500)]) {
      const { text, stale } = billingFailure(err, press)
      expect(text, press).not.toMatch(/nothing was/)
      expect(text, press).toMatch(/before you try again\.$/)
      expect(stale, press).toBe(true)
    }
    // Opening the form charges nobody.
    expect(billingFailure(refused('STRIPE_UNAVAILABLE', 502), 'pay').text).toBe("The payment form didn't open, and nothing was charged. Try again in a minute.")
    expect(billingFailure(new TypeError('Failed to fetch'), 'pay').text).toBe("We couldn't reach SchoolMule, and nothing was charged. Check your connection and try again.")
    expect(billingFailure(new TypeError('Failed to fetch'), 'details').text).toBe("We couldn't reach SchoolMule. Check your connection and try again.")
  })

  it('too many tries: how long to wait', () => {
    expect(billingFailure(refused('TOO_MANY_TRIES', 429, 'x', { retryAfterSeconds: 290 }), 'pay-now').text).toBe('Too many tries. Try again in 5 minutes.')
    expect(billingFailure(refused('TOO_MANY_TRIES', 429, 'x'), 'pay-now').text).toBe('Too many tries. Try again in a few minutes.')
    expect([1, 60, 61, 600].map(minutesText)).toEqual(['a minute', 'a minute', '2 minutes', '10 minutes'])
  })

  it('who to write to, when there is nothing they can do', () => {
    expect(billingFailure(refused('CUSTOM_PRICE_NEEDED', 400), 'pay').text).toMatch(/^We need to agree on a price for your school first\. Email /)
    expect(billingFailure(refused('BILLING_NOT_READY', 503), 'pay').text).toMatch(/^Paying online isn't ready yet, and nothing was charged\. Email /)
    expect(billingFailure(refused('BILLING_NOT_READY', 503), 'cancel').text).toMatch(/^This isn't available right now\. Email /)
  })
})
