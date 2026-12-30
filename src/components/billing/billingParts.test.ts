// What the billing page draws for a school: the prices, the plan that fits, and what it offers.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PLANS } from '@/lib/billing'
import type { BillingDetails } from '@/services/types/billing'
import CurrentPlan from './CurrentPlan'
import PlanPicker from './PlanPicker'

const billing = (over: Partial<BillingDetails> = {}): BillingDetails => ({
  enabled: true, state: 'trial', plan: null, interval: null, trialEndsAt: null, graceEndsAt: null, readOnlyFrom: null, currentPeriodEnd: null,
  cancelAtPeriodEnd: false, pastDueSince: null, students: 132, recommendedPlan: 'medium', overPlan: false, customMonthlyCents: null,
  plans: PLANS.map((p) => ({ ...p })), taxNote: null, ...over,
})
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const pick = (over: Partial<BillingDetails> = {}, interval: 'month' | 'year' = 'month') =>
  renderToStaticMarkup(createElement(PlanPicker, { billing: billing(over), interval, onInterval: () => {}, busy: null, disabled: false, onChoose: () => {} }))
const current = (over: Partial<BillingDetails>) =>
  renderToStaticMarkup(createElement(CurrentPlan, { billing: billing({ state: 'active', plan: 'medium', interval: 'month', ...over }), busy: false, onManage: () => {} }))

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
    const own = text(pick({ students: 340, recommendedPlan: 'custom', customMonthlyCents: 42_000 }))
    expect(own).toContain('Your school’s price')
    expect(own).toContain('$420 a month Or $4,200 a year')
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
    for (const said of ['Medium, 50 to 150 students', '$179 a month, plus applicable taxes', 'Renews February 20, 2099', 'Manage billing']) expect(shown).toContain(said)
    expect(text(current({ currentPeriodEnd: '2099-02-20T15:00:00.000Z', cancelAtPeriodEnd: true }))).toContain('Ends February 20, 2099')
  })

  it('shows only what Stripe charges: never the list price, or the price set for the school since', () => {
    const own = text(current({ plan: 'custom', customMonthlyCents: 50_000, charged: { amountCents: 42_000, interval: 'month', discountNote: null } }))
    expect(own).toContain('$420 a month, plus applicable taxes')
    expect(own.match(/\$[\d,.]*\d/g)).toEqual(['$420'])
    // Stripe's amount is before a discount, so the discount is said with it.
    expect(text(current({ charged: { amountCents: 17_900, interval: 'month', discountNote: '20% off for 3 months' } })))
      .toContain('$179 a month, plus applicable taxes Less your discount: 20% off for 3 months')
    // Not known: no price at all, also when it is asked to move up.
    for (const charged of [null, undefined]) expect(text(current({ charged, overPlan: true, students: 163, recommendedPlan: 'large', customMonthlyCents: 50_000 }))).not.toContain('$')
  })

  it('asks a school that outgrew its plan to move up, and blocks nothing', () => {
    expect(text(current({ students: 163, overPlan: true, recommendedPlan: 'large' })))
      .toContain('Your school has 163 students, and the Medium plan is for 50 to 150 students. Please move up to the Large plan in Manage billing. Stripe shows the new price before you confirm. Everything keeps working meanwhile.')
    expect(text(current({ plan: 'large', students: 340, overPlan: true, recommendedPlan: 'custom' }))).toContain('and we will agree on a price.')
    expect(text(current({}))).not.toContain('move up')
  })

  it('a plan chosen in the free trial starts; it doesn’t renew yet', () => {
    const chosen = text(current({ currentPeriodEnd: '2099-03-14T15:00:00.000Z', firstChargeOn: '2099-03-14T15:00:00.000Z', charged: { amountCents: 17_900, interval: 'month', discountNote: null } }))
    expect(chosen).toContain('First charge March 14, 2099')
    expect(chosen).not.toContain('Renews')
    expect(chosen).toContain('Manage billing')
  })

  it('one cancelled before it started has only the way to Stripe: no price, nothing to choose', () => {
    const cancelled = text(current({ state: 'trial', cancelAtPeriodEnd: true, charged: { amountCents: 17_900, interval: 'month', discountNote: null } }))
    expect(cancelled).toContain('Manage billing')
    expect(cancelled).not.toMatch(/\$|Update your card|Medium|move up/)
  })

  it('a failed payment gets the button that fixes it', () => {
    expect(text(current({ state: 'past_due' }))).toContain('Update your card')
    expect(text(current({ state: 'read_only' }))).toContain('Update your card')
  })
})
