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
    for (const said of ['Small Under 50 students $79 a month Or $790 a year', '$179 a month Or $1,790 a year', '$275 a month Or $2,750 a year']) expect(month).toContain(said)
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

  it('says the server’s words about tax', () => {
    expect(text(pick({ taxNote: 'Prices are in Canadian dollars. Tax is added.' }))).toContain('Prices are in Canadian dollars. Tax is added. You pay by card')
    expect(text(pick())).toContain('Prices are in Canadian dollars, plus applicable taxes. You pay by card')
  })

  it('every button says which plan, for someone who hears the page', () => {
    expect(pick()).toContain('aria-label="Choose the Medium plan, $179 a month"')
  })
})

describe('CurrentPlan', () => {
  it('says what it is, what it costs and when it renews', () => {
    const shown = text(current({ currentPeriodEnd: '2099-02-20T15:00:00.000Z' }))
    for (const said of ['Medium, 50 to 150 students', '$179 a month, plus applicable taxes', 'Renews February 20, 2099', 'Manage billing']) expect(shown).toContain(said)
    expect(text(current({ currentPeriodEnd: '2099-02-20T15:00:00.000Z', cancelAtPeriodEnd: true }))).toContain('Ends February 20, 2099')
  })

  it('asks a school that outgrew its plan to move up, and blocks nothing', () => {
    expect(text(current({ students: 163, overPlan: true, recommendedPlan: 'large' })))
      .toContain('Your school has 163 students, and the Medium plan is for 50 to 150 students. Please move up to the Large plan, $275 a month, in Manage billing. Everything keeps working meanwhile.')
    expect(text(current({ plan: 'large', students: 340, overPlan: true, recommendedPlan: 'custom' }))).toContain('and we will agree a price.')
    expect(text(current({}))).not.toContain('move up')
  })

  it('a failed payment gets the button that fixes it', () => {
    expect(text(current({ state: 'past_due' }))).toContain('Update your card')
  })
})
