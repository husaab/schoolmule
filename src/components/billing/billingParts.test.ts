// What the billing page draws for a school: the prices, the plan that fits, and what it offers.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PLANS } from '@/lib/billing'
import { invoiceRow } from '@/lib/billingManage'
import type { BillingDetails, BillingInvoice } from '@/services/types/billing'
import { PreviewCost } from './ChangePlanModal'
import ContactDetails from './ContactDetails'
import CurrentPlan from './CurrentPlan'
import { InvoiceList } from './Invoices'
import PaymentCard from './PaymentCard'
import PaymentDue from './PaymentDue'
import { Ready } from './PlanAndBilling'
import PlanPicker from './PlanPicker'
import type { AfterPaying, BillingView } from './useBilling'

const billing = (over: Partial<BillingDetails> = {}): BillingDetails => ({
  enabled: true, state: 'trial', plan: null, interval: null, charged: null, until: null, lastDay: null, daysLeft: null, trialEndsAt: null, graceEndsAt: null, readOnlyFrom: null,
  currentPeriodEnd: null, cancelAtPeriodEnd: false, ending: false, firstChargeOn: null, cancelledBeforeStart: false, chooseAgainFrom: null, pastDueSince: null, students: 132, recommendedPlan: 'medium', overPlan: false, customMonthlyCents: null,
  plans: PLANS.map((p) => ({ ...p })), taxNote: 'Prices are in Canadian dollars, plus applicable taxes.', publishableKey: 'pk_test_x', taxOn: true, paymentMethod: null, openInvoice: null, details: null, creditCents: 0, stripeAnswered: true,
  cancelEnds: null, cancelWouldEndOn: null, chargePending: false, can: { setUpPayment: false, choosePlan: true, changePlan: false, cancel: false, resume: false, updateCard: false, payNow: false, editDetails: false },
  ownerSet: false, terms: null, nextCharge: null, dueAtSetupCents: null, enforced: null, ...over,
})
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const pick = (over: Partial<BillingDetails> = {}, interval: 'month' | 'year' = 'month') =>
  renderToStaticMarkup(createElement(PlanPicker, { billing: billing(over), interval, onInterval: () => {}, busy: null, onChoose: () => {} }))
const HAS = { setUpPayment: false, choosePlan: false, changePlan: true, cancel: true, resume: false, updateCard: true, payNow: false, editDetails: true }
const plan = (over: Partial<BillingDetails> = {}) => billing({ state: 'active', plan: 'medium', interval: 'month', cancelEnds: 'period_end', can: HAS, ...over })
const current = (over: Partial<BillingDetails>, busy: string | null = null) => renderToStaticMarkup(createElement(CurrentPlan, { billing: plan(over), busy, onPress: () => {} }))
const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map(([, inside]) => text(inside).trim())

describe('PlanPicker', () => {
  it('shows each plan by the month or by the year', () => {
    const month = text(pick())
    for (const said of ['Small Under 50 students $79 a month Or $790 a year', '$179 a month Or $1,790 a year', 'Large 151 to 300 students $275 a month Or $2,750 a year']) expect(month).toContain(said)
    const year = text(pick({}, 'year'))
    for (const said of ['$790 a year Saves $158', '$1,790 a year Saves $358', '$2,750 a year Saves $550']) expect(year).toContain(said)
  })

  it('marks the one that fits, once; none while there is nobody to count', () => {
    expect(text(pick())).toContain('Medium Recommended')
    expect(pick().match(/Recommended/g)).toHaveLength(1)
    expect(pick({ students: 0, recommendedPlan: 'small' })).not.toContain('Recommended')
  })

  it('says so on a plan the school is too big for', () => {
    expect(text(pick()).match(/Your school has more students than this\./g)).toHaveLength(1)
    expect(text(pick({ students: 20, recommendedPlan: 'small' }))).not.toContain('Your school has')
  })

  it('over 300 students: who to ask, or the price that was agreed', () => {
    const ask = text(pick({ students: 340, recommendedPlan: 'custom' }))
    expect(ask).toContain('Over 300 students? Talk to us')
    expect(ask).not.toContain('Recommended')
    // The year is the server's own amount too, whatever twelve or ten months come to.
    const plans = [...PLANS.map((p) => ({ ...p })), { key: 'custom' as const, name: 'Custom', minStudents: 301, maxStudents: null, monthlyCents: 42_000, annualCents: 399_000 }]
    const own = text(pick({ students: 340, recommendedPlan: 'custom', customMonthlyCents: 42_000, plans }))
    expect(own).toContain('Custom plan')
    expect(own).toContain('$420 a month Or $3,990 a year')
    expect(own).not.toContain('Talk to us')
  })

  it('words each plan’s range from the numbers the server sends', () => {
    const plans = PLANS.map((p) => (p.key === 'large' ? { ...p, minStudents: 160, maxStudents: 320 } : { ...p }))
    expect(text(pick({ plans }))).toContain('Large 160 to 320 students')
  })

  it('says the server’s words about tax', () => {
    expect(text(pick({ taxNote: 'Prices are in Canadian dollars. Tax is added.' }))).toContain('Prices are in Canadian dollars. Tax is added. You pay by card')
    expect(text(pick())).toContain('Prices are in Canadian dollars, plus applicable taxes. You pay by card')
  })

  it('every button says which plan, for someone who hears the page', () => {
    expect(pick()).toContain('aria-label="Choose the Medium plan, $179 a month"')
  })
})

describe('CurrentPlan', () => {
  it('says what it is, what is charged and when it renews', () => {
    const shown = text(current({ currentPeriodEnd: '2099-02-20T15:00:00.000Z', charged: { amountCents: 17_900, interval: 'month', discountNote: null } }))
    for (const said of ['Medium, 50 to 150 students', '$179 a month, plus applicable taxes', 'Renews February 20, 2099']) expect(shown).toContain(said)
    // A cancelled one: the last day it works, whatever Stripe's period says.
    expect(text(current({ currentPeriodEnd: '2099-02-20T15:00:00.000Z', cancelAtPeriodEnd: true, ending: true, lastDay: '2099-02-10' }))).toContain('Ends February 10, 2099')
  })

  it('shows only what Stripe charges: never the list price, or the price set for the school since', () => {
    const own = text(current({ plan: 'custom', customMonthlyCents: 50_000, charged: { amountCents: 42_000, interval: 'month', discountNote: null } }))
    expect(own).toContain('Plan Custom plan')
    expect(own).toContain('$420 a month, plus applicable taxes')
    expect(own.match(/\$[\d,.]*\d/g)).toEqual(['$420'])
    // Stripe's amount is before a discount, so the discount is said with it.
    expect(text(current({ charged: { amountCents: 17_900, interval: 'month', discountNote: '20% off for 3 months' } })))
      .toContain('$179 a month, plus applicable taxes Less your discount: 20% off for 3 months')
    // Not known: no price at all, also when it is asked to move up.
    expect(text(current({ charged: null, overPlan: true, students: 163, recommendedPlan: 'large', customMonthlyCents: 50_000 }))).not.toContain('$')
  })

  it('asks a school that outgrew its plan to move up, and blocks nothing', () => {
    expect(text(current({ students: 163, overPlan: true, recommendedPlan: 'large' })))
      .toContain('Your school has 163 students, and the Medium plan is for 50 to 150 students. Please move up to the Large plan: press Change plan. You see what it costs before you confirm. Everything keeps working meanwhile.')
    expect(text(current({ plan: 'large', students: 340, overPlan: true, recommendedPlan: 'custom' }))).toContain('and we will agree on a price.')
    // One that can't change it now (it is ending, or a payment is due) isn't asked to.
    expect(text(current({ students: 163, overPlan: true, recommendedPlan: 'large', can: { ...HAS, changePlan: false } }))).not.toContain('move up')
    expect(text(current({}))).not.toContain('move up')
  })

  it('a plan chosen in the free trial starts; it doesn’t renew yet', () => {
    const chosen = text(current({ currentPeriodEnd: '2099-03-14T15:00:00.000Z', firstChargeOn: '2099-03-14T15:00:00.000Z', charged: { amountCents: 17_900, interval: 'month', discountNote: null } }))
    expect(chosen).toContain('First charge March 14, 2099')
    expect(chosen).not.toContain('Renews')
  })

  it('has the buttons the server says do something, and no others', () => {
    expect(buttons(current({}))).toEqual(['Change plan', 'Cancel plan'])
    expect(buttons(current({ ending: true, lastDay: '2099-02-10', can: { ...HAS, changePlan: false, cancel: false, resume: true } }))).toEqual(['Keep my plan'])
    // Cancelled in Stripe before its first charge: the two ways out.
    expect(buttons(current({ state: 'trial', cancelledBeforeStart: true, can: { ...HAS, changePlan: false, cancel: false, resume: true } }))).toEqual(['Keep my plan', 'Choose a different plan'])
    expect(buttons(current({ state: 'past_due', can: { ...HAS, changePlan: false, payNow: true } }))).toEqual(['Cancel plan'])
  })

  it('while one works, none can be pressed', () => {
    expect(current({}, 'cancel').match(/<button[^>]* disabled=""/g)).toHaveLength(2)
    expect(current({}, 'card').match(/<button[^>]* disabled=""/g)).toHaveLength(2)
  })

  it('credit is said, and what it does', () => {
    expect(text(current({ creditCents: 5_000 }))).toContain('Credit $50.00, comes off your next charges')
    expect(text(current({}))).not.toContain('Credit')
  })
})

const VISA = { brand: 'visa', last4: '4242', expMonth: 4, expYear: 2099 }

describe('PaymentCard', () => {
  const card = (over: Partial<BillingDetails>, secret: string | null = null) =>
    renderToStaticMarkup(createElement(PaymentCard, { billing: plan(over), busy: null, form: secret ? { secret, n: 1 } : null, onUpdate: () => {}, onClose: () => {}, onDone: () => {} }))

  it('is the card on file, or that there is none, or that it isn’t known', () => {
    expect(text(card({ paymentMethod: VISA }))).toContain('Visa ending in 4242 Expires 04/2099')
    expect(text(card({}))).toContain('No card on file.')
    expect(buttons(card({}))).toEqual(['Add a card'])
    const unknown = card({ stripeAnswered: false })
    expect(text(unknown)).not.toContain('No card on file')
    expect(buttons(unknown)).toEqual(['Update card'])
  })

  it('with Stripe’s form open there is a way back, and it says where the card goes', () => {
    const open = card({ paymentMethod: VISA }, 'cs_test_1')
    expect(buttons(open)).toEqual(['Don’t change it'])
    expect(text(open)).toContain('Card details go straight to Stripe, our payment provider. SchoolMule never sees your card number.')
    // What opens the form is never written into the page.
    expect(open).not.toContain('cs_test_1')
  })

  it('no form without Stripe’s key', () => {
    expect(text(card({ publishableKey: null }, 'cs_test_1'))).toContain('Card payments aren’t set up yet. Email us at info@schoolmule.ca')
  })
})

describe('PaymentDue', () => {
  const due = (over: Partial<BillingDetails> = {}, failure: Parameters<typeof PaymentDue>[0]['failure'] = null) =>
    renderToStaticMarkup(createElement(PaymentDue, { billing: plan({ state: 'past_due', openInvoice: { amountCents: 20_227, dueOn: null, hostedPayable: true }, paymentMethod: VISA, ...over }), busy: null, failure, onPay: () => {}, onUpdateCard: () => {} }))

  it('says what is due, and tries the card', () => {
    expect(text(due())).toContain('$202.27 is due Pay now tries your Visa ending in 4242.')
    expect(buttons(due())).toEqual(['Pay now', 'Update card'])
    expect(buttons(due({ paymentMethod: null }))).toEqual(['Add a card'])
  })

  it('a refusal is in the bank’s words, next to the button', () => {
    const refused = due({}, { text: 'The card has expired. Use another card.', fix: 'card', stale: false })
    expect(refused).toContain('role="alert"')
    expect(text(refused)).toContain('The card has expired. Use another card.')
    // The way past it is there already, and now it is the first thing to press.
    expect(buttons(refused)).toEqual(['Update card', 'Pay now'])
    expect(refused).toMatch(/bg-accent[^>]*>Update card/)
    expect(due()).toMatch(/bg-accent[^>]*>Pay now/)
  })
})

describe('ContactDetails', () => {
  const details = { name: 'Maple Grove Academy', email: 'office@example.test', address: { line1: '1 Example St', line2: null, city: 'Toronto', province: 'ON', postalCode: 'M5V 2T6', country: 'CA' } }
  const contact = (over: Partial<BillingDetails>, editing = false) =>
    renderToStaticMarkup(createElement(ContactDetails, { billing: plan({ details, ...over }), busy: null, editing, failure: null, onEdit: () => {}, onClose: () => {}, onSave: () => {} }))

  it('shows who the receipts go to and the address', () => {
    expect(text(contact({}))).toContain('Name on receipts Maple Grove Academy Receipts go to office@example.test Billing address 1 Example St Toronto ON M5V 2T6')
    expect(text(contact({ details: { name: null, email: null, address: null } }))).toContain('Billing address None yet')
    expect(text(contact({ details: { name: null, email: null, address: null }, taxOn: false }))).not.toContain('Billing address')
    expect(text(contact({ details: null, stripeAnswered: false }))).toContain('Your billing details didn’t load.')
  })

  it('a refusal is by the button that was pressed, not above a long form', () => {
    const refused = renderToStaticMarkup(createElement(ContactDetails, {
      billing: plan({ details }), busy: null, editing: true, failure: { text: "That address isn't recognized.", fix: null, stale: false }, onEdit: () => {}, onClose: () => {}, onSave: () => {},
    }))
    expect(refused.indexOf('role="alert"')).toBeGreaterThan(refused.indexOf('id="billing-country"'))
    expect(refused.indexOf('role="alert"')).toBeLessThan(refused.indexOf('Save details'))
  })

  it('asks for the address only when tax goes by it', () => {
    expect(contact({}, true)).toContain('id="billing-postal"')
    expect(contact({}, true)).toContain('<option value="ON" selected="">Ontario</option>')
    expect(contact({ taxOn: false }, true)).not.toContain('billing-postal')
    // One in another country keeps it.
    expect(contact({ details: { ...details, address: { ...details.address, country: 'FR', province: 'IDF' } } }, true)).toContain('<option value="FR" selected="">FR</option>')
  })
})

describe('InvoiceList', () => {
  const list = (rows: BillingInvoice[]) => renderToStaticMarkup(createElement(InvoiceList, { rows: rows.map(invoiceRow) }))
  const invoice: BillingInvoice = { number: 'A1-0002', date: '2027-01-20T15:00:00.000Z', amountCents: 20_227, chargedCents: 20_227, status: 'paid', pdfUrl: 'https://pay.stripe.test/i.pdf', receiptUrl: 'https://pay.stripe.test/r' }

  it('opens Stripe’s own files in a new tab', () => {
    const html = list([invoice])
    expect(text(html)).toContain('January 20, 2027 A1-0002 $202.27 Paid Download Receipt')
    expect(html.match(/target="_blank" rel="noopener noreferrer"/g)).toHaveLength(2)
    expect(html).toContain('aria-label="Download invoice A1-0002"')
  })

  it('one that isn’t paid has no receipt, and none at all says so', () => {
    expect(text(list([{ ...invoice, status: 'unpaid', receiptUrl: null }]))).toContain('Unpaid Download')
    expect(list([{ ...invoice, status: 'unpaid', receiptUrl: null }])).not.toContain('Receipt')
    expect(text(list([]))).toContain('No invoices yet.')
  })
})

describe('PreviewCost', () => {
  it('says today and next before the button, and what it is made of', () => {
    const shown = text(renderToStaticMarkup(createElement(PreviewCost, {
      billing: plan(), preview: {
        plan: 'large', interval: 'month', dueTodayCents: 10_453, taxTodayCents: 1_203, leavesCredit: false, creditUsedCents: 0, creditCents: 0, nextChargeCents: 31_075, nextChargeOn: '2099-02-20T15:00:00.000Z', prorationDate: 1,
        lines: [{ description: 'Remaining time on Large plan', amountCents: 9_250 }],
      },
    })))
    expect(shown).toContain('Today you pay $104.53, including $12.03 tax. From February 20, 2099, $310.75 a month, including any tax.')
    expect(shown).toContain('Remaining time on Large plan $92.50 Tax $12.03 Due today $104.53')
  })
})

describe('the page, read again and again', () => {
  const view = (after: AfterPaying, back: BillingView['back'] = null): BillingView => ({
    billing: null, failed: false, after, back, reload: () => {}, checkAgain: async () => ({ asked: true, retryAfterSeconds: null }), take: async (change) => change(), takeSurely: async () => ({ late: false }), confirmPaid: () => {}, settle: () => {},
  })
  const page = (over: Partial<BillingDetails>, after: AfterPaying = null, back: BillingView['back'] = null) => text(renderToStaticMarkup(createElement(Ready, { billing: plan(over), view: view(after, back) })))

  it('paid here, then cancelled somewhere else: the thanks goes', () => {
    expect(page({}, 'paid')).toContain('Thanks. Your plan is active.')
    expect(page({ ending: true, lastDay: '2099-02-10' }, 'paid')).not.toContain('Thanks')
    expect(page({ state: 'trial', plan: null, interval: null, can: { ...HAS, choosePlan: true, changePlan: false, cancel: false, updateCard: false, editDetails: true } }, 'paid')).not.toContain('Thanks')
    expect(page({ state: 'past_due', pastDueSince: '2099-01-01T15:00:00.000Z' }, 'paid')).not.toContain('Thanks')
  })

  it('back from the bank with a new card, while something is due: what is still due, and how to pay it', () => {
    const html = page({ state: 'past_due', openInvoice: { amountCents: 20_227, dueOn: null, hostedPayable: true }, paymentMethod: VISA, can: { ...HAS, changePlan: false, payNow: true } }, null, { done: { what: 'card' } })
    expect(html).toContain('Your new card is saved. $202.27 is still due. Pay now')
  })

  it('waiting for news in the trial speaks of no payment', () => {
    const over = { state: 'trial', plan: null, interval: null, can: { ...HAS, choosePlan: true, changePlan: false, cancel: false, updateCard: false, editDetails: false } } as const
    expect(page(over, 'unconfirmed')).toContain('We haven’t had confirmation yet. If you finished the form')
    expect(page({ ...over, state: 'grace' }, 'unconfirmed')).toContain('We haven’t had confirmation of a payment.')
  })

  it('invoices of a school that may never have paid aren’t announced before there are any', () => {
    expect(page({ state: 'trial', plan: null, interval: null, currentPeriodEnd: '2099-02-10T15:00:00.000Z' })).not.toContain('Invoices')
    expect(page({})).toContain('Invoices Loading your invoices…')
  })
})

describe('a plan agreed with SchoolMule', () => {
  const TERMS = [{ from: '2020-01', monthlyCents: 7_500 }, { from: '2098-07', monthlyCents: null }, { from: '2098-09', monthlyCents: 15_000 }]
  const AGREED = { ...HAS, changePlan: false, cancel: false }
  const agreed = (over: Partial<BillingDetails> = {}): Partial<BillingDetails> => ({
    ownerSet: true, plan: 'custom', plans: [], recommendedPlan: null, cancelEnds: null, terms: TERMS, nextCharge: { on: '2098-01-01', monthlyCents: 7_500 }, taxLabel: 'HST', enforced: false, can: AGREED, paymentMethod: VISA, ...over,
  })
  const invited = (over: Partial<BillingDetails> = {}) => agreed({ state: 'invited', plan: null, interval: null, charged: null, paymentMethod: null, dueAtSetupCents: 0, can: { ...AGREED, setUpPayment: true, updateCard: false, editDetails: false }, ...over })
  const view = (after: AfterPaying, back: BillingView['back'] = null): BillingView => ({
    billing: null, failed: false, after, back, reload: () => {}, checkAgain: async () => ({ asked: true, retryAfterSeconds: null }), take: async (change) => change(), takeSurely: async () => ({ late: false }), confirmPaid: () => {}, settle: () => {},
  })
  const html = (over: Partial<BillingDetails>, back: BillingView['back'] = null) => renderToStaticMarkup(createElement(Ready, { billing: plan(over), view: view(null, back) }))
  const WORDS = '$75 a month plus HST until June 2098. Not billed in July and August 2098. $150 a month from September 2098.'

  it('before there is a card: the terms, when it is charged, and one thing to press', () => {
    const shown = text(html(invited()))
    expect(shown).toContain(`Set up payment for your school's plan. ${WORDS} Nothing is charged today. Your card will be charged $75 plus HST on January 1, 2098.`)
    expect(buttons(html(invited()))).toEqual(['Add a card'])
    expect(shown).toContain('To change or stop your plan, talk to us .')
  })

  it('with a card: the same parts as for others, and nothing to change or cancel', () => {
    const shown = text(html(agreed()))
    for (const said of ["Your school's plan is set up.", WORDS, 'Next charge $75 plus HST on January 1, 2098', 'Visa ending in 4242', 'Invoices', 'Billing details', 'talk to us']) expect(shown).toContain(said)
    expect(buttons(html(agreed()))).toEqual(['Update card', 'Edit details'])
  })

  it('never our own prices, a plan to choose, a discount, or read-only, in any state that isn’t held to paying', () => {
    const failed = { state: 'payment_failed', openInvoice: { amountCents: 8_475, dueOn: null, hostedPayable: true } } as const
    for (const over of [invited(), agreed(), agreed({ ...failed, can: { ...AGREED, payNow: true } }), agreed({ ...failed, plan: null, charged: null, can: { ...AGREED, setUpPayment: true, updateCard: false } })]) {
      const shown = text(html(over))
      expect(shown, over.state).not.toMatch(/\$79|\$179|\$275|Small|Medium|Large|Choose|Change plan|Cancel plan|Keep my plan|[Dd]iscount|code|read-only|free trial|students/)
    }
    expect(buttons(html(agreed({ ...failed, can: { ...AGREED, payNow: true } })))).toEqual(['Pay now', 'Update card', 'Update card', 'Edit details'])
    expect(text(html(agreed(failed)))).toContain("We couldn't take your school's payment. Update your card, then pay what is due.")
  })

  it('the tax: none is named before the school’s address is known', () => {
    const shown = text(html(invited({ taxLabel: null })))
    expect(shown).toContain('$75 a month plus applicable taxes until June 2098.')
    expect(shown).toContain('Your card will be charged $75 plus applicable taxes on January 1, 2098.')
    expect(shown).not.toContain('HST')
    expect(text(html(agreed({ nextCharge: { on: '2098-01-01', monthlyCents: 7_500, totalCents: 8_475, taxCents: 975 } })))).toContain('Next charge $84.75 ($75 plus $9.75 HST) on January 1, 2098')
  })

  it('back from the bank: said once it is so', () => {
    expect(text(html(agreed(), { done: { what: 'set-up' } }))).toContain('Thanks. Payment is set up.')
    expect(text(html(invited(), { done: { what: 'set-up' } }))).not.toContain('Thanks')
  })

  it('back from the bank, and it came to nothing: why, where it can be tried again', () => {
    const failure = { text: "We couldn't finish setting up payment. Try again.", fix: null, stale: false }
    const shown = html(invited(), { at: 'set-up', failure })
    expect(shown.indexOf('finish setting up payment')).toBeGreaterThan(shown.indexOf('id="set-up"'))
    expect(text(shown)).not.toContain('new card')
    // Stripe's news made it so in the meantime: that, and not what went wrong.
    const since = text(html(agreed(), { at: 'set-up', failure }))
    expect(since).toContain('Thanks. Payment is set up.')
    expect(since).not.toContain('finish setting up payment')
    // For a card on file, by the card.
    const card = html(agreed(), { at: 'card', failure: { ...failure, text: 'The card on file is your Visa ending in 4242.' } })
    expect(card.indexOf('The card on file is')).toBeGreaterThan(card.indexOf('id="card"'))
  })

  it('back from the bank without an address: billing details are open, with what they are for', () => {
    const missing = { text: "Add your school's billing address to finish.", fix: 'details', stale: false } as const
    const shown = html(invited({ can: { ...AGREED, setUpPayment: true, updateCard: false } }), { at: 'set-up', failure: missing })
    expect(text(shown)).toContain("Add your school's billing address to finish.")
    expect(shown).toContain('id="billing-line1"')
    expect(html(invited({ can: { ...AGREED, setUpPayment: true, updateCard: false } }))).not.toContain('id="billing-line1"')
  })
})

describe('the words', () => {
  it('nothing sends anybody away from SchoolMule', () => {
    const everything = [pick(), current({}), current({ overPlan: true, recommendedPlan: 'large', students: 163 })].join()
    expect(text(everything)).not.toMatch(/on Stripe’s|secure page|Manage billing|opens on Stripe/)
  })
})
