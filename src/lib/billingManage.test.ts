import { describe, expect, it } from 'vitest'
import { ApiError } from '@/services/apiClient'
import type { BillingDetails, BillingInvoice, PlanPreview } from '@/services/types/billing'
import { PLANS } from './billing'
import {
  answerWasLost, billingFailure, billingSections, cancelWords, cardWords, changeRows, confirmingWords, didNotHappen, doneWords, dueWords, formatAmount, happened, invoiceRow, isCurrentChoice, mayBeDone, minutesText, newAmounts,
  previewRows, previewWords, wasDone, type BillingPress, type Done,
} from './billingManage'

const NOW = new Date('2027-01-23T15:00:00.000Z')
const iso = (day: string) => `${day}T15:00:00.000Z`
const CAN = { setUpPayment: false, choosePlan: false, changePlan: true, cancel: true, resume: false, updateCard: true, payNow: false, editDetails: true }
const NOTHING_CAN = { setUpPayment: false, choosePlan: true, changePlan: false, cancel: false, resume: false, updateCard: false, payNow: false, editDetails: false }

/** A school that pays for Medium by the month. */
const paying = (over: Partial<BillingDetails> = {}): BillingDetails => ({
  enabled: true, state: 'active', plan: 'medium', interval: 'month', charged: { amountCents: 17_900, interval: 'month', discountNote: null },
  until: null, lastDay: null, daysLeft: null, trialEndsAt: '2026-12-21T04:59:59.999Z', graceEndsAt: '2026-12-28T04:59:59.999Z', readOnlyFrom: null,
  currentPeriodEnd: iso('2027-02-20'), cancelAtPeriodEnd: false, ending: false, firstChargeOn: null, cancelledBeforeStart: false, chooseAgainFrom: null,
  pastDueSince: null, students: 132, recommendedPlan: 'medium', overPlan: false, customMonthlyCents: null,
  plans: [...PLANS.map((p) => ({ ...p })), { key: 'custom', name: 'Custom', minStudents: 301, maxStudents: null, monthlyCents: null, annualCents: null }], taxNote: 'Prices are in Canadian dollars, plus applicable taxes.',
  publishableKey: 'pk_test_x', taxOn: true, paymentMethod: { brand: 'visa', last4: '4242', expMonth: 4, expYear: 2030 }, openInvoice: null,
  details: { name: 'Maple Grove Academy', email: 'office@example.test', address: null }, creditCents: 0, stripeAnswered: true, cancelEnds: 'period_end', cancelWouldEndOn: null, chargePending: false, can: CAN,
  ownerSet: false, terms: null, nextCharge: null, dueAtSetupCents: null, enforced: null, ...over,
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
  const shown = (b: BillingDetails) => Object.entries(billingSections(b)).filter(([, on]) => on && on !== 'no').map(([name, on]) => (on === 'if-any' ? `${name} if any` : name)).sort()

  it('a school without a plan chooses one, and nothing else is there', () => {
    expect(shown(trial())).toEqual(['choose'])
    // It looked at the payment form once, so Stripe knows it. There is still nothing to manage.
    expect(shown(trial({ can: { ...NOTHING_CAN, editDetails: true }, details: { name: 'x', email: 'y', address: null } }))).toEqual(['choose', 'invoices if any'])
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

  it('one back on its trial shows invoices only if it has any: its plan may have ended before it cost anything, or it paid once', () => {
    const over = { plan: null, interval: null, charged: null, currentPeriodEnd: iso('2027-02-06'), can: { ...NOTHING_CAN, editDetails: true }, details: { name: 'x', email: 'y', address: null } }
    for (const state of ['trial', 'grace'] as const) expect(shown(trial({ ...over, state })), state).toEqual(['choose', 'invoices if any'])
  })

  it('one whose plan has ended chooses again, and still has its invoices', () => {
    expect(shown(paying({ state: 'read_only', plan: null, interval: null, charged: null, can: { ...NOTHING_CAN, editDetails: true } }))).toEqual(['choose', 'details', 'invoices if any'])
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
    plan: 'large', interval: 'month', dueTodayCents: 10_453, taxTodayCents: 1_203, leavesCredit: false, creditUsedCents: 0, creditCents: 0, nextChargeCents: 31_075, nextChargeOn: iso('2027-02-20'), prorationDate: 1_800_000_000,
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
    expect(said({ plan: 'small', dueTodayCents: 0, leavesCredit: true, taxTodayCents: -2_548, creditCents: 10_000, nextChargeCents: 0 })).toEqual({
      today: 'Nothing is due today. You have $100.00 of credit left, which comes off your next charges.', next: 'It covers your next charge, on February 20.',
    })
    expect(said({ plan: 'small', dueTodayCents: 0, creditCents: 5_000, nextChargeCents: 3_927 }).next).toBe('Your next charge is $39.27 on February 20, after that credit.')
    // Credit from before pays for today.
    expect(said({ dueTodayCents: 0, creditUsedCents: 10_453, creditCents: 0 }).today).toBe('Nothing is due today: your credit covers it.')
  })

  it('in the free trial nothing is due today', () => {
    expect(said({ dueTodayCents: 0, taxTodayCents: 0, lines: [], nextChargeOn: '2027-02-07T04:59:59.000Z' }, chosen())).toEqual({
      today: 'Nothing is due today.', next: 'Your first charge is $310.75 on February 6, including any tax.',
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
    expect(previewRows({ ...up, leavesCredit: true, taxTodayCents: -2_548, dueTodayCents: 0, creditCents: 22_148 }).slice(-3)).toEqual([
      { label: 'Tax given back', amount: '-$25.48' }, { label: 'Due today', amount: '$0.00', total: true }, { label: 'Kept as credit', amount: '$221.48' },
    ])
    expect(previewRows({ ...up, lines: [], taxTodayCents: 0, dueTodayCents: 0 })).toEqual([])
    expect(previewRows({ ...up, lines: [{ description: null, amountCents: 500 }] })[0].label).toBe('Change of plan')
  })

  it('offers the plans that have a price, and says what the school pays now, never our list for it', () => {
    expect(changeRows(paying(), 'month')).toEqual([
      { key: 'small', name: 'Small', about: 'Under 50 students', price: '$79 a month', note: null }, { key: 'medium', name: 'Medium', about: '50 to 150 students', price: '$179 a month', note: 'Your plan now' },
      { key: 'large', name: 'Large', about: '151 to 300 students', price: '$275 a month', note: null },
    ])
    expect(changeRows(paying(), 'year').map((row) => [row.price, row.note])).toEqual([['$790 a year', null], ['$1,790 a year', null], ['$2,750 a year', null]])
    // Our list went up since: it still pays what it paid, and the new price is a change.
    const older = paying({ charged: { amountCents: 14_900, interval: 'month', discountNote: null } })
    expect(changeRows(older, 'month')[1]).toMatchObject({ price: '$179 a month', note: 'You pay $149 a month now' })
    expect(isCurrentChoice(older, 'medium', 'month')).toBe(false)
    // Not known: no price at all, and not a change.
    expect(changeRows(paying({ charged: null }), 'month')[1]).toMatchObject({ price: null, note: 'Your plan now' })
  })

  it('a price of its own is offered once it is set, and a new one is a change', () => {
    const own = paying({ customMonthlyCents: 42_000, plans: paying().plans.map((p) => (p.key === 'custom' ? { ...p, monthlyCents: 42_000, annualCents: 399_000 } : p)) })
    expect(changeRows(own, 'month')[3]).toEqual({ key: 'custom', name: 'Custom plan', about: 'The price we agreed on with your school', price: '$420 a month', note: null })
    // The year is the server's own amount, not ten times the month.
    expect(changeRows(own, 'year')[3].price).toBe('$3,990 a year')
    expect([isCurrentChoice(own, 'medium', 'month'), isCurrentChoice(own, 'medium', 'year'), isCurrentChoice(own, 'large', 'month')]).toEqual([true, false, false])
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
  it('a plan that is paid for runs to its end, and no day is worked out here', () => {
    expect(cancelWords(paying(), NOW)).toEqual({
      text: 'Your plan runs to the end of the time already paid for, and everything works as it does now until then. After that SchoolMule is read-only until you choose a plan.',
      points: ['Nothing more is charged after that.', 'Nothing is deleted.', 'You can change your mind until then.'],
    })
    // The renewal’s own date is never named: for an hour at each renewal it is the wrong one.
    expect(JSON.stringify(cancelWords(paying(), NOW))).not.toContain('February')
  })

  it('names the day once the server sends it', () => {
    expect(cancelWords(paying({ cancelWouldEndOn: '2027-02-19' }), NOW)).toEqual({
      text: 'Your plan runs through February 19, and everything works as it does now until then. After that SchoolMule is read-only until you choose a plan.',
      points: ['Nothing more is charged after that.', 'Nothing is deleted.', 'You can change your mind until February 19.'],
    })
    // Trial days given since go on after it: the page says until when, once it is done.
    expect(cancelWords(paying({ cancelWouldEndOn: '2027-02-19', trialEndsAt: '2027-03-10T04:59:59.999Z' }), NOW).text).toBe('Your plan runs through February 19, and everything works as it does now until then.')
  })

  it('while the server can’t say how it would end, neither does the page', () => {
    for (const b of [paying({ cancelEnds: null, stripeAnswered: false }), chosen({ cancelEnds: null })]) expect(cancelWords(b, NOW)).toEqual({ text: 'We can’t say just now when your plan would end. Try again in a minute.', points: ['Nothing is deleted.'] })
  })

  it('while a renewal is being taken, it says that this one still is', () => {
    const { points } = cancelWords(paying({ chargePending: true, cancelWouldEndOn: '2027-03-20' }), NOW)
    expect(points[0]).toBe('A payment for the next period is being taken now; cancelling stops the ones after it.')
    expect(points).toContain('Nothing more is charged after that.')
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
    for (const b of [paying({ currentPeriodEnd: null }), paying({ cancelWouldEndOn: null }), chosen({ trialEndsAt: null }), owes({ lastDay: null, openInvoice: null })]) {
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
  const ALL: BillingPress[] = ['pay', 'set-up', 'card', 'save-card', 'pay-now', 'preview', 'change', 'cancel', 'keep', 'start-over', 'details', 'invoices']
  const CODES = [
    ['BAD_INPUT', 400], ['ADDRESS_NOT_FOUND', 400], ['CUSTOM_PRICE_NEEDED', 400], ['CARD_DECLINED', 402], ['SCHOOL_NOT_FOUND', 404], ['BILLING_NOT_NEEDED', 409], ['ALREADY_SUBSCRIBED', 409], ['CHECKOUT_BUSY', 409],
    ['NO_SUBSCRIPTION', 409], ['CHANGED', 409], ['NO_NEW_CARD', 409], ['NO_CARD', 409], ['SAME_PLAN', 409], ['PLAN_ENDING', 409], ['PAYMENT_DUE', 409], ['ADDRESS_NEEDED', 409], ['PRICE_CHANGED', 409], ['NOT_CANCELLED', 409],
    ['PAYMENT_PROCESSING', 409], ['OUTCOME_UNKNOWN', 502], ['DONE_RELOAD', 500], ['SET_BY_SCHOOLMULE', 409], ['NO_CUSTOMER', 409], ['TOO_MANY_TRIES', 429], ['STRIPE_UNAVAILABLE', 502], ['BILLING_NOT_READY', 503], ['SERVER_ERROR', 500],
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

  it('says it can’t tell when it can’t: nothing about what was charged, or cancelled', () => {
    for (const press of ['set-up', 'save-card', 'pay-now', 'change', 'cancel', 'keep', 'start-over'] as const) for (const err of [new TypeError('Failed to fetch'), new ApiError('', { status: 504 })]) {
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

  it('the server says when nothing was changed, and when it isn’t sure: its words, and the page is read again', () => {
    // Said only when it is known.
    for (const [code, status] of [['STRIPE_UNAVAILABLE', 502], ['SERVER_ERROR', 500]] as const) {
      expect(billingFailure(refused(code, status, 'Nothing was changed.'), 'pay-now'), code).toEqual({ text: 'Nothing was changed.', fix: null, stale: false })
      expect(answerWasLost(refused(code, status)), code).toBe(false)
    }
    for (const press of ALL) expect(billingFailure(refused('OUTCOME_UNKNOWN', 502, "We're not sure that went through. Reload this page before trying again."), press), press)
      .toEqual({ text: "We're not sure that went through. Reload this page before trying again.", fix: null, stale: true })
  })

  it('which answers are lost ones, to be looked up', () => {
    for (const err of [new TypeError('Failed to fetch'), refused('OUTCOME_UNKNOWN', 502), new ApiError('', { status: 504 }), new ApiError('', { status: 500 })]) expect(answerWasLost(err)).toBe(true)
    // The server said no: that is an answer.
    for (const err of [refused('CARD_DECLINED', 402), refused('CHANGED'), refused('BILLING_NOT_READY', 503), refused('TOO_MANY_TRIES', 429)]) expect(answerWasLost(err)).toBe(false)
  })

  it('done, and only the page couldn’t be read after it: never called a failure', () => {
    const done = refused('DONE_RELOAD', 500, 'That went through. Reload this page to see it.')
    for (const press of ALL) expect(billingFailure(done, press), press).toEqual({ text: 'That went through. Reload this page to see it.', fix: null, stale: true })
    expect(wasDone(done)).toBe(true)
    expect([refused('OUTCOME_UNKNOWN', 502), refused('SERVER_ERROR', 500), new TypeError('x')].map(wasDone)).toEqual([false, false, false])
    expect(answerWasLost(refused('OUTCOME_UNKNOWN', 502))).toBe(true)
  })

  it('plans switched off under an open page', () => {
    expect(billingFailure(refused('NOT_FOUND', 404, 'Not found'), 'pay-now')).toEqual({ text: "Plans aren't available right now.", fix: null, stale: true })
    expect(billingFailure(refused('SCHOOL_NOT_FOUND', 404), 'pay-now').text).toBe('The server’s words.')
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

describe('what came of a press, only for as long as it is so', () => {
  const said = (done: Done, b: BillingDetails) => doneWords(done, b)?.text ?? null
  const ended = paying({ state: 'read_only', plan: null, interval: null, charged: null, can: NOTHING_CAN })
  const ending = paying({ ending: true, lastDay: '2027-02-20', can: { ...CAN, cancel: false, resume: true } })

  it('thanks for a plan goes when the plan does, wherever it was cancelled', () => {
    expect(said({ what: 'started' }, paying())).toBe('Thanks. Your plan is active.')
    expect(said({ what: 'started' }, chosen())).toBe('Thanks. Your plan is set.')
    for (const b of [trial(), ending, ended, owes(), paying({ cancelledBeforeStart: true })]) expect(said({ what: 'started' }, b), b.state).toBeNull()
  })

  it('so does the word that a payment went through', () => {
    expect(doneWords({ what: 'settled' }, paying())).toEqual({ at: 'top', text: 'Thanks. Your payment went through.', payNow: false })
    // Its answer was lost, and it was looked up.
    expect(said({ what: 'settled', late: true }, paying())).toBe('That payment went through.')
    for (const b of [owes(), ended, ending, paying({ openInvoice: owes().openInvoice })]) expect(said({ what: 'settled' }, b), b.state).toBeNull()
  })

  it('a new card pays nothing: what is due is said with it, and how to pay it', () => {
    expect(doneWords({ what: 'card' }, paying())).toEqual({ at: 'card', text: 'Your new card is saved.', payNow: false })
    expect(doneWords({ what: 'card' }, owes())).toEqual({ at: 'card', text: 'Your new card is saved. $202.27 is still due.', payNow: true })
    // Paid since, or no card's part of the page any more.
    expect(doneWords({ what: 'card' }, ended)).toMatchObject({ at: 'top' })
  })

  it('a change, a cancellation and keeping it, each while it is so', () => {
    const changed: Done = { what: 'changed', plan: 'medium', interval: 'month', chargedCents: 10_453 }
    expect(doneWords(changed, paying())).toEqual({ at: 'plan', text: 'Your plan is changed. $104.53 was charged to your card.', payNow: false })
    expect(said({ ...changed, chargedCents: 0 }, paying())).toBe('Your plan is changed.')
    expect(said(changed, paying({ plan: 'large' }))).toBeNull()
    expect(said({ what: 'cancelled' }, ending)).toBe('Your plan is cancelled.')
    expect(said({ what: 'cancelled' }, paying())).toBeNull()
    expect(said({ what: 'kept' }, paying())).toBe('Your plan goes on.')
    expect(said({ what: 'kept' }, ending)).toBeNull()
    // Cancelled at once: the plan's own part of the page is gone, so it is said above.
    expect(doneWords({ what: 'cancelled' }, trial())).toMatchObject({ at: 'top', text: 'Your plan is cancelled.' })
  })
})

describe('an answer that was lost, looked up', () => {
  it('knows from the page whether it happened', () => {
    const change = { plan: 'large', interval: 'month' } as const
    expect([happened('pay-now', owes()), happened('pay-now', paying())]).toEqual([false, true])
    expect([happened('change', paying(), change), happened('change', paying({ plan: 'large', charged: { amountCents: 27_500, interval: 'month', discountNote: null } }), change)]).toEqual([false, true])
    expect([happened('cancel', paying()), happened('cancel', paying({ ending: true })), happened('cancel', trial())]).toEqual([false, true, true])
    expect([happened('keep', paying({ ending: true })), happened('keep', paying())]).toEqual([false, true])
    expect([happened('start-over', trial({ plan: 'medium', cancelledBeforeStart: true })), happened('start-over', trial())]).toEqual([false, true])
  })

  it('a new card: by the one that is on file now, which may be the same one typed in again', () => {
    const before = { brand: 'visa', last4: '0341', expMonth: 12, expYear: 2034 }
    expect(happened('save-card', paying({ paymentMethod: { ...before, last4: '4242' } }), { card: before })).toBe(true)
    expect(happened('save-card', paying({ paymentMethod: before }), { card: before })).toBe(false)
    expect(happened('save-card', paying({ paymentMethod: before }), { card: null })).toBe(true)
    // Stripe didn't answer: then no card means nothing.
    expect(happened('save-card', paying({ paymentMethod: null, stripeAnswered: false }), { card: before })).toBe(false)
    expect(didNotHappen('save-card', paying()).text).toBe('The card on file is your Visa ending in 4242. If that isn’t the new one, add it again.')
    expect(didNotHappen('save-card', paying({ paymentMethod: null })).text).toBe("We don't see a new card yet. Wait a minute before you add it again.")
  })

  it('somebody at it already is Stripe’s own news about the same card: looked up too', () => {
    const busy = new ApiError('Someone at your school is doing this right now.', { status: 409, code: 'CHECKOUT_BUSY' })
    expect(mayBeDone(busy, 'set-up')).toBe(true)
    expect(mayBeDone(busy, 'save-card')).toBe(true)
    expect(mayBeDone(busy, 'pay-now')).toBe(false)
    expect(mayBeDone(new ApiError('', { status: 409, code: 'ADDRESS_NEEDED' }), 'set-up')).toBe(false)
    expect(mayBeDone(new TypeError('Failed to fetch'), 'cancel')).toBe(true)
  })

  it('and says so when it didn’t', () => {
    expect(didNotHappen('pay-now', owes()).text).toBe("That payment didn't go through: $202.27 is still due. Try again, or update your card.")
    expect(didNotHappen('cancel', paying()).text).toBe("Your plan wasn't cancelled. Try again in a minute.")
    for (const press of ['change', 'keep', 'start-over'] as const) expect(didNotHappen(press, paying()).text, press).toMatch(/Try again in a minute\.$/)
  })
})

it('waiting after the form for a card speaks of the card, and never of plans to choose', () => {
  const agreed = paying({ ownerSet: true, state: 'invited', plan: null })
  expect(confirmingWords(agreed, 'paid').title).toBe('Your card is being confirmed. This page will update.')
  expect(confirmingWords(paying(), 'card').title).toBe('Your card is being confirmed. This page will update.')
  expect(confirmingWords(agreed, 'paid').unconfirmed).toBe('We haven’t had confirmation yet. If you finished the form, this page will update in a minute. Otherwise add your card below.')
})

it('waiting for a plan speaks of a payment only when one is taken today', () => {
  expect(confirmingWords(trial()).title).toBe('Your plan is being confirmed. This page will update.')
  expect(confirmingWords(null).title).toBe('Your plan is being confirmed. This page will update.')
  expect(confirmingWords(trial({ state: 'grace' })).title).toBe('Your payment is being confirmed. This page will update.')
  expect(confirmingWords(trial()).unconfirmed).not.toMatch(/pa(y|id)/i)
  expect(confirmingWords(ended()).unconfirmed).toContain('If you paid')
})
function ended() { return paying({ state: 'read_only', plan: null, interval: null, charged: null, can: NOTHING_CAN }) }

describe('an agreed plan', () => {
  const AGREED = { ...CAN, changePlan: false, cancel: false }
  const agreed = (over: Partial<BillingDetails> = {}) => paying({
    ownerSet: true, plan: 'custom', plans: [], recommendedPlan: null, cancelEnds: null, terms: [{ from: '2027-01', monthlyCents: 7_500 }], nextCharge: { on: '2027-02-01', monthlyCents: 7_500 }, enforced: false, can: AGREED, ...over,
  })
  const invited = (over: Partial<BillingDetails> = {}) => agreed({ state: 'invited', plan: null, interval: null, charged: null, currentPeriodEnd: null, can: { ...AGREED, setUpPayment: true, updateCard: false, editDetails: false }, ...over })
  const shown = (b: BillingDetails) => Object.entries(billingSections(b)).filter(([, on]) => on && on !== 'no').map(([name, on]) => (on === 'if-any' ? `${name} if any` : name)).sort()

  it('has no plans to choose from, in any state', () => {
    for (const b of [invited(), agreed(), agreed({ state: 'payment_failed' }), agreed({ state: 'read_only', plan: null, charged: null, can: { ...AGREED, setUpPayment: true, updateCard: false } })]) expect(billingSections(b).choose, b.state).toBe(false)
  })

  it('asks for a card first, then shows the same parts as for anybody', () => {
    expect(shown(invited())).toEqual(['setUp'])
    // Stripe knows it once the form was opened; an earlier plan may have left invoices.
    expect(shown(invited({ can: { ...AGREED, setUpPayment: true, updateCard: false } }))).toEqual(['details', 'invoices if any', 'setUp'])
    expect(shown(agreed())).toEqual(['card', 'details', 'invoices', 'plan'])
    expect(shown(agreed({ state: 'payment_failed', openInvoice: { amountCents: 8_475, dueOn: null, hostedPayable: true }, can: { ...AGREED, payNow: true } }))).toEqual(['card', 'details', 'due', 'invoices', 'plan'])
    // A month an earlier plan left unpaid is due, though this one is well.
    expect(shown(agreed({ openInvoice: { amountCents: 8_475, dueOn: null, hostedPayable: true }, can: { ...AGREED, payNow: true } }))).toContain('due')
  })

  it('is never told about choosing or changing a plan, whatever the server refuses', () => {
    const PRESSES: BillingPress[] = ['set-up', 'card', 'save-card', 'pay-now', 'details', 'invoices']
    // The server's words, where they are meant for everybody.
    const SERVER: [string, number, string][] = [
      ['ALREADY_SUBSCRIBED', 409, 'Your school already has a plan. You can change it on this page.'], ['NO_SUBSCRIPTION', 409, 'Your school has no plan yet. Choose one first.'], ['NO_CUSTOMER', 409, 'There are no billing details yet. Choose a plan first.'],
      ['BAD_INPUT', 400, 'Choose a plan, paid monthly or yearly.'], ['CUSTOM_PRICE_NEEDED', 400, 'Contact SchoolMule for a price for your school.'], ['PLAN_ENDING', 409, 'Your plan is set to end. Keep your plan first, then change it.'], ['SAME_PLAN', 409, 'Your school is on that plan already.'],
      ['PAYMENT_DUE', 409, 'There is a payment to settle first. Then you can change your plan.'], ['NOT_CANCELLED', 409, 'Your school has no cancelled plan to clear.'], ['PRICE_CHANGED', 409, 'The amount has changed since you saw it.'],
    ]
    for (const press of PRESSES) for (const [code, status, message] of SERVER) {
      // Of the details, BAD_INPUT says what is wrong with what was typed.
      if (press === 'details' && code === 'BAD_INPUT') continue
      expect(billingFailure(new ApiError(message, { status, code }), press, true).text, `${press} ${code}`).not.toMatch(/[Cc]hoose|change (it|your plan)|Keep your plan|cancelled plan|agree on a price|on that plan/)
    }
    const words = (code: string) => billingFailure(new ApiError('x', { status: 409, code }), 'set-up', true).text
    expect(words('ALREADY_SUBSCRIBED')).toBe("Your school's payment is already set up.")
    expect(words('NO_SUBSCRIPTION')).toBe("Your school's plan isn't active right now. Talk to us.")
    // What the bank or the server says for this school too stays as it is.
    expect(billingFailure(new ApiError('The card has expired. Use another card.', { status: 402, code: 'CARD_DECLINED' }), 'pay-now', true).text).toBe('The card has expired. Use another card.')
  })

  it('an address that is missing is what finishes it', () => {
    const missing = new ApiError("Add your school's billing address first. It is needed to work out the tax.", { status: 409, code: 'ADDRESS_NEEDED' })
    for (const press of ['set-up', 'save-card'] as const) expect(billingFailure(missing, press, true)).toEqual({ text: "Add your school's billing address to finish.", fix: 'details', stale: false })
    expect(billingFailure(missing, 'preview').text).toBe("Add your school's billing address first. It is needed to work out the tax.")
  })

  it('set up: said while it is, and looked up when the answer is lost', () => {
    expect(doneWords({ what: 'set-up' }, agreed())).toEqual({ at: 'top', text: 'Thanks. Payment is set up.', payNow: false })
    for (const b of [invited(), agreed({ state: 'payment_failed' })]) expect(doneWords({ what: 'set-up' }, b), b.state).toBeNull()
    expect([happened('set-up', invited()), happened('set-up', agreed())]).toEqual([false, true])
    expect(didNotHappen('set-up', invited()).text).toBe("We couldn't finish setting up payment. Wait a minute, then add the card again if this page still asks for it.")
  })
})
