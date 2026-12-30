import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import type { BillingDetails, BillingState, SchoolBilling } from '@/services/types/billing'
import { PERMISSIONS } from './permissions'
import {
  BILLING_PATH, CUSTOM_PRICE_RANGE, PLANS, annualSaving, cancelledBeforeStart, bannerFor, billingDay, billingFailure, chargedPrice, billingPageShows, billingSummary, centsFromDollars, customAnnualCents, formatPrice,
  hasSubscription, noticeShowsOn, observeBilling, planForStudents, planPrice, planRange, showsOwnPrice, startingPrice, trialEndAfter, trialLinksToBilling, isWebAddress, waitForPlan,
} from './billing'

describe('the plans', () => {
  it('are the prices the owner set', () => {
    expect(PLANS.map((p) => [p.key, p.monthlyCents, p.annualCents])).toEqual([
      ['small', 7900, 79000],
      ['medium', 17900, 179000],
      ['large', 27500, 275000],
    ])
    expect(startingPrice()).toBe('$79')
  })

  it('a year costs ten months', () => {
    for (const p of PLANS) expect(p.annualCents, p.key).toBe((p.monthlyCents ?? 0) * 10)
    expect(PLANS.map((p) => formatPrice(annualSaving(p)))).toEqual(['$158', '$358', '$550'])
    expect(customAnnualCents(42_050)).toBe(420_500)
  })

  it('go by the number of students, with the ends where the owner drew them', () => {
    const at = (n: number) => planForStudents(n)
    expect([0, 1, 49].map(at)).toEqual(['small', 'small', 'small'])
    expect([50, 51, 150].map(at)).toEqual(['medium', 'medium', 'medium'])
    expect([151, 300].map(at)).toEqual(['large', 'large'])
    expect([301, 2000].map(at)).toEqual(['custom', 'custom'])
  })

  it('every count belongs to one plan, and more students never means a smaller one', () => {
    const order = ['small', 'medium', 'large', 'custom']
    for (let n = 0; n < 400; n++) expect(order.indexOf(planForStudents(n + 1)), String(n)).toBeGreaterThanOrEqual(order.indexOf(planForStudents(n)))
    for (const p of PLANS) for (const n of [p.minStudents, p.maxStudents]) expect(planForStudents(n), `${p.key} ${n}`).toBe(p.key)
    // No number is in two plans, and none falls between them.
    PLANS.slice(1).forEach((p, i) => expect(p.minStudents).toBe(PLANS[i].maxStudents + 1))
    expect(PLANS.map((p) => [p.minStudents, p.maxStudents])).toEqual([[0, 49], [50, 150], [151, 300]])
  })

  it('say who they are for', () => {
    expect(PLANS.map(planRange)).toEqual(['Under 50 students', '50 to 150 students', '151 to 300 students'])
    expect(planRange({ minStudents: 301, maxStudents: null })).toBe('Over 300 students')
    // From the numbers it is given, whatever they are.
    expect(planRange({ minStudents: 0, maxStudents: 79 })).toBe('Under 80 students')
    expect(planRange({ minStudents: 80, maxStudents: 200 })).toBe('80 to 200 students')
  })
})

describe('formatPrice', () => {
  it('has no cents when there are none, and a comma from a thousand', () => {
    expect([7900, 79000, 179000, 7950, 7905, 0].map(formatPrice)).toEqual(['$79', '$790', '$1,790', '$79.50', '$79.05', '$0'])
  })

  it('with how often it is paid', () => {
    expect(planPrice(PLANS[0], 'month')).toBe('$79 a month')
    expect(planPrice(PLANS[2], 'year')).toBe('$2,750 a year')
    expect(planPrice({ monthlyCents: null, annualCents: null }, 'month')).toBeNull()
  })
})

const iso = (day: string, time = '15:00') => `${day}T${time}:00.000Z`
const NOW = new Date(iso('2027-01-23'))
const at = (state: BillingState, until: string | null = null, daysLeft: number | null = null): SchoolBilling => ({ state, until, daysLeft })
const admin = { isFullAdmin: true, now: NOW }
const staff = { isFullAdmin: false, now: NOW }
const family = { isFullAdmin: false, family: true, now: NOW }

describe('bannerFor', () => {
  it('counts a trial down from seven days', () => {
    const text = (day: string) => bannerFor(at('trial', iso(day)), admin)?.text ?? null
    expect(text('2027-02-20')).toBeNull()
    expect(text('2027-01-31')).toBeNull()
    expect(text('2027-01-30')).toBe('Your free trial ends in 7 days.')
    expect(text('2027-01-28')).toBe('Your free trial ends in 5 days.')
    expect(text('2027-01-25')).toBe('Your free trial ends in 2 days.')
    expect(text('2027-01-24')).toBe('Your free trial ends tomorrow.')
    expect(bannerFor(at('trial', iso('2027-01-23', '20:00')), admin)?.text).toBe('Your free trial ends today.')
  })

  it('counts on the school’s calendar, not UTC’s', () => {
    // 9 pm on the 22nd in Toronto, already the 23rd in UTC.
    const now = new Date(iso('2027-01-23', '02:00'))
    expect(bannerFor(at('trial', iso('2027-01-23')), { isFullAdmin: true, now })?.text).toBe('Your free trial ends tomorrow.')
  })

  it('goes by the server’s count when it sends no date', () => {
    expect(bannerFor(at('trial', null, 3), admin)?.text).toBe('Your free trial ends in 3 days.')
    expect(bannerFor(at('trial', null, 12), admin)).toBeNull()
    expect(bannerFor(at('trial'), admin)).toBeNull()
  })

  it('a trial that ran out while the page was open has ended', () => {
    expect(bannerFor(at('trial', iso('2027-01-23', '14:00')), admin)?.text).toBe('Your free trial has ended. Choose a plan to keep working.')
  })

  it('says until when, in the week after a trial and after a failed payment', () => {
    expect(bannerFor(at('grace', iso('2027-02-06')), admin)?.text).toBe('Your free trial has ended. Choose a plan by February 6 to keep working.')
    expect(bannerFor(at('grace', iso('2027-01-23', '20:00')), admin)?.text).toBe('Your free trial has ended. Choose a plan today to keep working.')
    expect(bannerFor(at('grace'), admin)?.text).toBe('Your free trial has ended. Choose a plan to keep working.')
    expect(bannerFor(at('past_due', iso('2027-02-06')), admin)?.text).toBe("We couldn't take your payment. Update your card by February 6 to keep working.")
    expect(bannerFor(at('past_due'), admin)?.text).toBe("We couldn't take your payment. Update your card to keep working.")
  })

  it('a full admin gets the way to fix it', () => {
    const action = (b: SchoolBilling) => bannerFor(b, admin)?.action
    expect(action(at('trial', iso('2027-01-28')))).toEqual({ href: BILLING_PATH, label: 'Choose a plan' })
    expect(action(at('grace', iso('2027-02-06')))).toEqual({ href: BILLING_PATH, label: 'Choose a plan' })
    expect(action(at('past_due', iso('2027-02-06')))).toEqual({ href: BILLING_PATH, label: 'Update your card' })
    // Its plan ended, or its card failed: the page says which.
    expect(action(at('read_only'))).toEqual({ href: BILLING_PATH, label: 'Open Plan and billing' })
  })

  it('other staff are told who to ask, never what went wrong with the money', () => {
    for (const b of [at('trial', iso('2027-01-28')), at('grace', iso('2027-02-06')), at('past_due', iso('2027-02-06')), at('read_only')]) {
      const banner = bannerFor(b, staff)
      expect(banner?.text, b.state).toMatch(/[Aa]sk your school's administrator\.$/)
      expect(banner?.text, b.state).not.toMatch(/card|payment|\$/)
      expect(banner?.action, b.state).toBeNull()
    }
    expect(bannerFor(at('grace', iso('2027-02-06')), staff)?.text)
      .toBe("Your school's free trial has ended. SchoolMule becomes read-only on February 6. Questions? Ask your school's administrator.")
    expect(bannerFor(at('grace'), staff)?.text).toContain('becomes read-only soon.')
    expect(bannerFor(at('past_due', iso('2027-02-06')), staff)?.text).toBe("Your school's plan needs attention by February 6. Ask your school's administrator.")
    expect(bannerFor(at('trial', iso('2027-01-24')), staff)?.text).toBe("Your school's free trial ends tomorrow. Questions? Ask your school's administrator.")
  })

  it('families hear only that it is read-only', () => {
    for (const b of [at('trial', iso('2027-01-24')), at('grace', iso('2027-02-06')), at('past_due', iso('2027-02-06')), at('active')]) expect(bannerFor(b, family), b.state).toBeNull()
    expect(bannerFor(at('read_only'), family)).toEqual({ tone: 'info', text: "Your school's SchoolMule is read-only for now. You can still see everything.", action: null })
  })

  it('a cancelled plan says when it ends, from seven days out, to full admins only', () => {
    const ending = (day: string, time?: string): SchoolBilling => ({ ...at('active', iso(day, time)), ending: true })
    expect(bannerFor(ending('2027-02-20'), admin)).toBeNull()
    expect(bannerFor(ending('2027-01-31'), admin)).toBeNull()
    expect(bannerFor(ending('2027-01-30'), admin)).toEqual({
      tone: 'info', text: 'Your plan ends on January 30. After that SchoolMule is read-only until you choose a plan.', action: { href: BILLING_PATH, label: 'Open Plan and billing' },
    })
    expect(bannerFor(ending('2027-01-23', '20:00'), admin)?.text).toBe('Your plan ends today. After that SchoolMule is read-only until you choose a plan.')
    expect(bannerFor(ending('2027-01-23', '14:00'), admin)?.text).toBe('Your plan has ended. Choose a plan to keep working.')
    for (const viewer of [staff, family]) expect(bannerFor(ending('2027-01-24'), viewer)).toBeNull()
    // Trial days that outlast what was paid for: read-only comes later than the plan's end.
    expect(bannerFor({ ...ending('2027-01-30'), readOnlyFrom: iso('2027-02-07') }, admin)?.text)
      .toBe('Your plan ends on January 30. SchoolMule becomes read-only on February 7 unless you choose a plan.')
    expect(bannerFor({ ...ending('2027-01-30'), readOnlyFrom: iso('2027-01-30') }, admin)?.text)
      .toBe('Your plan ends on January 30. After that SchoolMule is read-only until you choose a plan.')
    // Without a date there is only the server's count; without either, nothing to say.
    expect(bannerFor({ ...at('active', null, 3), ending: true }, admin)?.text).toBe('Your plan ends in 3 days. After that SchoolMule is read-only until you choose a plan.')
    expect(bannerFor({ ...at('active'), ending: true }, admin)).toBeNull()
    expect(bannerFor(at('active', iso('2027-01-24')), admin)).toBeNull()
  })

  it('gets stronger as it matters more', () => {
    expect([at('trial', iso('2027-01-28')), at('grace', iso('2027-02-06')), at('past_due', iso('2027-02-06')), at('read_only')].map((b) => bannerFor(b, admin)?.tone))
      .toEqual(['info', 'warning', 'warning', 'stopped'])
  })

  it('is nothing for a plan chosen in the free trial, however close its first charge is', () => {
    for (const viewer of [admin, staff, family]) expect(bannerFor({ ...at('active'), firstChargeOn: iso('2027-01-24') }, viewer)).toBeNull()
  })

  it('is nothing for a school that pays, never pays, or whose server doesn’t say', () => {
    for (const viewer of [admin, staff, family]) for (const b of [at('active'), at('exempt'), null, undefined]) expect(bannerFor(b, viewer)).toBeNull()
  })

  it('never shows a date it can’t read, or uses a dash', () => {
    for (const state of ['trial', 'grace', 'past_due', 'read_only'] as const) {
      const text = bannerFor(at(state, 'soon', 3), admin)?.text ?? ''
      expect(text, state).not.toMatch(/Invalid|NaN|undefined|null|—/)
      expect(text.length, state).toBeGreaterThan(10)
    }
  })
})

describe('noticeShowsOn', () => {
  it('is every page of the school’s own', () => {
    for (const p of ['/dashboard', '/get-started', '/admin-panel/billing', '/settings', '/parent/dashboard', '/student', '/student/items/i1/quiz', '/messages']) expect(noticeShowsOn(p), p).toBe(true)
  })

  it('and not the way in, or Observe', () => {
    for (const p of ['/login', '/signup/maplegrove', '/start', '/reset-password', '/verify-email', '/school-approval', '/student-invite', '/email-login', '/qr', '/observe/schools']) expect(noticeShowsOn(p), p).toBe(false)
  })
})

const fullAdmin = { role: 'ADMIN', isFullAdmin: true, permissions: [...PERMISSIONS] }
const details = (over: Partial<BillingDetails> = {}): BillingDetails => ({
  enabled: true, state: 'trial', plan: null, interval: null, trialEndsAt: iso('2027-02-06'), graceEndsAt: iso('2027-02-13'), readOnlyFrom: iso('2027-02-13'),
  currentPeriodEnd: null, cancelAtPeriodEnd: false, pastDueSince: null, students: 132, recommendedPlan: 'medium', overPlan: false, customMonthlyCents: null,
  plans: PLANS.map((p) => ({ ...p })), taxNote: 'Plus applicable taxes.', ...over,
})

describe('billingPageShows', () => {
  it('goes by the session until the page has asked', () => {
    expect(billingPageShows({ ...fullAdmin, schoolBilling: at('trial', iso('2027-02-06')) })).toBe(true)
    expect(billingPageShows({ ...fullAdmin, schoolBilling: at('active') })).toBe(true)
    // A school from before plans, plans switched off, an older server: nothing.
    for (const schoolBilling of [null, undefined, at('exempt')]) expect(billingPageShows({ ...fullAdmin, schoolBilling })).toBe(false)
  })

  it('then by the answer', () => {
    const user = { ...fullAdmin, schoolBilling: at('trial', iso('2027-02-06')) }
    expect(billingPageShows(user, details())).toBe(true)
    expect(billingPageShows(user, details({ state: 'exempt' }))).toBe(false)
    expect(billingPageShows(user, { enabled: false })).toBe(false)
  })

  it('is for full admins only', () => {
    const schoolBilling = at('grace', iso('2027-02-06'))
    expect(billingPageShows({ role: 'ADMIN', isFullAdmin: false, permissions: ['school_setup', 'finance'], schoolBilling })).toBe(false)
    for (const role of ['TEACHER', 'PARENT', 'STUDENT']) expect(billingPageShows({ role, schoolBilling }, details()), role).toBe(false)
  })

  it('and so is the trial line’s link', () => {
    expect(trialLinksToBilling({ ...fullAdmin, schoolBilling: at('trial', iso('2027-02-06')) })).toBe(true)
    expect(trialLinksToBilling({ ...fullAdmin, schoolBilling: null })).toBe(false)
  })
})

describe('billingSummary', () => {
  const say = (over: Partial<BillingDetails>) => billingSummary(details(over), NOW)

  it('a trial, with the day it ends and what choosing now means', () => {
    expect(say({}).title).toBe('Your free trial ends in 14 days, on February 6.')
    expect(say({ trialEndsAt: iso('2027-01-24') }).title).toBe('Your free trial ends tomorrow, January 24.')
    expect(say({ trialEndsAt: iso('2027-01-23', '20:00') }).title).toBe('Your free trial ends today.')
    // The first charge waits for the trial's end, unless Stripe has too little time left to wait.
    expect(say({}).text).toBe("Choose a plan whenever you are ready. Your card isn't charged until your free trial ends.")
    for (const trialEndsAt of [iso('2027-01-25'), iso('2027-01-24'), null]) {
      expect(say({ trialEndsAt }).text, String(trialEndsAt)).toBe('Choose a plan to carry on. Stripe shows when your card is charged before you pay.')
    }
  })

  it('the week after', () => {
    const summary = say({ state: 'grace', trialEndsAt: iso('2027-01-22'), graceEndsAt: iso('2027-01-29') })
    expect(summary.title).toBe('Your free trial has ended. Choose a plan by January 29 to keep working.')
    expect(summary.text).toBe('After that SchoolMule is read-only until you do. Nothing is deleted.')
  })

  it('read-only, for the reason it is', () => {
    expect(say({ state: 'read_only' }).title).toBe('Your free trial has ended, so SchoolMule is read-only. Choose a plan to carry on.')
    // The server takes the plan away once its subscription has ended; what was paid for stays.
    expect(say({ state: 'read_only', plan: null, currentPeriodEnd: iso('2027-01-01'), readOnlyFrom: iso('2027-01-01') }).title)
      .toBe('Your plan has ended, so SchoolMule is read-only. Choose a plan to carry on.')
    // Stripe gave up on the card: the subscription is still there.
    expect(say({ state: 'read_only', plan: 'medium', interval: 'month', currentPeriodEnd: iso('2027-01-01') }).title)
      .toBe("We couldn't take your payment, so SchoolMule is read-only. Update your card to carry on.")
    expect(say({ state: 'read_only', plan: 'medium', interval: 'month', pastDueSince: iso('2027-01-10') }).title)
      .toBe("We couldn't take your payment, so SchoolMule is read-only. Update your card to carry on.")
    // Cancelled before the first charge: it was the trial that ran out, not a plan.
    expect(say({ state: 'read_only', plan: null, currentPeriodEnd: iso('2027-01-13'), graceEndsAt: iso('2027-01-20'), readOnlyFrom: iso('2027-01-20') }).title)
      .toBe('Your free trial has ended, so SchoolMule is read-only. Choose a plan to carry on.')
    expect(say({ state: 'read_only' }).text)
      .toBe("Everyone can still see everything. Nothing has been deleted. While read-only, your school's sign-up page, forms and shop are closed and Muley is off.")
  })

  it('a plan, and when it renews or ends', () => {
    const paying = { state: 'active', plan: 'medium', interval: 'month', currentPeriodEnd: iso('2027-02-20'), readOnlyFrom: iso('2027-02-20') } as const
    expect(say(paying)).toMatchObject({ title: "You're on the Medium plan.", text: 'It renews on February 20.' })
    expect(say({ ...paying, interval: 'year', currentPeriodEnd: iso('2028-01-20') }).text).toBe('It renews on January 20, 2028.')
    expect(say({ ...paying, cancelAtPeriodEnd: true })).toMatchObject({
      title: 'Your Medium plan ends on February 20.',
      text: 'After that SchoolMule is read-only until you choose a plan. To keep it, open Manage billing.',
    })
    // Trial days that run past what was paid for still count.
    expect(say({ ...paying, cancelAtPeriodEnd: true, readOnlyFrom: iso('2027-03-02') }).text)
      .toBe('SchoolMule becomes read-only on March 2 unless you choose a plan. To keep this one, open Manage billing.')
    // Already ended in Stripe, with paid days left: there is nothing to keep, so they choose again.
    expect(say({ ...paying, plan: null, interval: null, cancelAtPeriodEnd: true })).toMatchObject({
      title: 'Your plan ends on February 20.',
      text: 'After that SchoolMule is read-only. Choose a plan to carry on without a break.',
    })
    expect(say({ ...paying, plan: 'custom' }).title).toBe("You're on your school's own plan.")
    expect(say({ ...paying, currentPeriodEnd: null }).text).toBeNull()
  })

  it('a plan chosen in the free trial: when it starts, and what is charged then', () => {
    const chosen = { state: 'active', plan: 'medium', interval: 'month', currentPeriodEnd: iso('2027-03-14'), firstChargeOn: iso('2027-03-14'), readOnlyFrom: null, charged: { amountCents: 17_900, interval: 'month', discountNote: null } } as const
    expect(say(chosen)).toEqual({ title: 'Your plan starts on March 14.', text: 'Your card will be charged $179 then, plus applicable taxes.' })
    expect(say({ ...chosen, firstChargeOn: iso('2027-01-23', '20:00') }).title).toBe('Your plan starts today.')
    // Stripe takes about an hour to charge the card.
    expect(say({ ...chosen, firstChargeOn: iso('2027-01-23', '14:30') }).title).toBe('Your plan starts today.')
    expect(say({ ...chosen, charged: { ...chosen.charged, discountNote: '20% off for 3 months' } }).text)
      .toBe('Your card will be charged $179 then, less your discount (20% off for 3 months), plus applicable taxes.')
    // Not known: never a price of ours.
    for (const charged of [null, undefined]) expect(say({ ...chosen, charged }).text).toBe('Your card will be charged then.')
  })

  it('a plan cancelled before it started: the trial goes on', () => {
    const cancelled = { state: 'trial', plan: 'medium', interval: 'month', cancelAtPeriodEnd: true, currentPeriodEnd: iso('2027-02-06'), trialEndsAt: iso('2027-02-06') } as const
    expect(cancelledBeforeStart(details(cancelled))).toBe(true)
    expect(say(cancelled)).toEqual({ title: 'You cancelled your plan before it started. Your free trial runs to February 6.', text: 'To keep the plan after all, open Manage billing.' })
    expect(say({ ...cancelled, state: 'grace', trialEndsAt: iso('2027-01-22'), graceEndsAt: iso('2027-01-29') })).toEqual({
      title: 'You cancelled your plan before it started, and your free trial has ended.',
      text: 'You can choose a plan here as soon as Stripe has closed the old one. Everything keeps working until January 29.',
    })
    // Stripe has closed it: an ordinary trial again.
    expect(cancelledBeforeStart(details({ ...cancelled, plan: null }))).toBe(false)
    expect(cancelledBeforeStart(details({ state: 'active', plan: 'medium', cancelAtPeriodEnd: true }))).toBe(false)
  })

  it('a date says its year only when it is most of a year away', () => {
    const now = new Date(iso('2026-12-30'))
    expect(billingSummary(details({ state: 'grace', graceEndsAt: iso('2027-01-03') }), now).title).toContain('by January 3 to')
    expect(bannerFor(at('grace', iso('2027-01-03')), { isFullAdmin: true, now })?.text).toContain('by January 3 to')
    expect(say({ state: 'active', plan: 'medium', interval: 'year', currentPeriodEnd: iso('2028-01-20') }).text).toBe('It renews on January 20, 2028.')
  })

  it('a payment that failed', () => {
    expect(say({ state: 'past_due', plan: 'medium', interval: 'month', pastDueSince: iso('2027-01-20'), readOnlyFrom: iso('2027-01-27') })).toMatchObject({
      title: "We couldn't take your payment. Update your card by January 27 to keep working.",
      text: 'After that SchoolMule is read-only until it is paid. Nothing is deleted.',
    })
  })

  it('has words for every state, whatever is missing', () => {
    const states: BillingState[] = ['exempt', 'trial', 'grace', 'read_only', 'active', 'past_due']
    for (const state of states) {
      const { title, text } = say({ state, trialEndsAt: null, graceEndsAt: null, readOnlyFrom: null })
      expect(title.length, state).toBeGreaterThan(10)
      expect(`${title} ${text ?? ''}`, state).not.toMatch(/Invalid|NaN|undefined|null|—/)
    }
  })
})

describe('chargedPrice', () => {
  it('is Stripe’s amount, or nothing', () => {
    expect(chargedPrice({ amountCents: 42_000, interval: 'month', discountNote: null })).toBe('$420 a month')
    expect(chargedPrice({ amountCents: 179_000, interval: 'year', discountNote: 'x' })).toBe('$1,790 a year')
    // One made by hand in Stripe can run for longer, or not say.
    expect(chargedPrice({ amountCents: 120_000, interval: '3 months', discountNote: null })).toBe('$1,200 every 3 months')
    expect(chargedPrice({ amountCents: 120_000, interval: null, discountNote: null })).toBe('$1,200')
    expect(chargedPrice(null)).toBeNull()
    expect(chargedPrice(undefined)).toBeNull()
  })
})

describe('what the page offers', () => {
  it('Manage billing for a plan that is running or waiting for a payment, and plans for everyone else', () => {
    expect(hasSubscription(details({ state: 'active', plan: 'small' }))).toBe(true)
    expect(hasSubscription(details({ state: 'past_due', plan: 'small', pastDueSince: iso('2027-01-20') }))).toBe(true)
    expect(hasSubscription(details({ state: 'read_only', plan: 'small', pastDueSince: iso('2027-01-10') }))).toBe(true)
    // Unpaid for longer, and Stripe still has it: a second one would be refused.
    expect(hasSubscription(details({ state: 'read_only', plan: 'small', currentPeriodEnd: iso('2027-01-01') }))).toBe(true)
    // It ended, now or at the end of what was paid for: they choose again.
    expect(hasSubscription(details({ state: 'read_only', plan: null, currentPeriodEnd: iso('2027-01-01') }))).toBe(false)
    expect(hasSubscription(details({ state: 'active', plan: null, cancelAtPeriodEnd: true, currentPeriodEnd: iso('2027-02-20') }))).toBe(false)
    for (const state of ['trial', 'grace', 'read_only'] as const) expect(hasSubscription(details({ state })), state).toBe(false)
  })

  it('the school’s own price when it has one, or is over 300 students', () => {
    expect(showsOwnPrice(details())).toBe(false)
    expect(showsOwnPrice(details({ students: 340, recommendedPlan: 'custom' }))).toBe(true)
    expect(showsOwnPrice(details({ customMonthlyCents: 42_000 }))).toBe(true)
  })
})

describe('billingFailure', () => {
  const refused = (code: string, status = 409) => new ApiError('server words', { status, code })

  it('says what to do about each refusal', () => {
    expect(billingFailure(refused('ALREADY_SUBSCRIBED'))).toEqual({ text: 'Your school already has a plan. To change it, open Manage billing.', manage: true })
    expect(billingFailure(refused('CUSTOM_PRICE_NEEDED', 400)).text).toMatch(/^We need to agree on a price for your school first\. Email /)
    expect(billingFailure(refused('BILLING_NOT_NEEDED')).text).toBe("Your school doesn't need a plan. There is nothing to pay.")
    expect(billingFailure(refused('CHECKOUT_BUSY')).text).toBe('A payment for your school is still being confirmed. Try again in a few minutes.')
    expect(billingFailure(refused('BILLING_NOT_READY', 503)).text).toMatch(/^Paying online isn't ready yet, and nothing was charged\. Email /)
    expect(billingFailure(refused('NO_CUSTOMER')).text).toBe('There is no billing to manage yet. Choose a plan first.')
  })

  it('otherwise the server’s words, or that nothing was charged', () => {
    expect(billingFailure(new ApiError('Choose a plan.', { status: 400, code: 'BAD_PLAN' })).text).toBe('Choose a plan.')
    expect(billingFailure(new ApiError('stack trace', { status: 502 })).text).toBe("The payment page didn't open, and nothing was charged. Try again in a minute.")
    expect(billingFailure(new TypeError('Failed to fetch')).text).toBe("We couldn't reach SchoolMule, and nothing was charged. Check your connection and try again.")
  })
})

it('isWebAddress lets only a web address through', () => {
  expect(isWebAddress('https://pay.example.test/s1')).toBe(true)
  for (const bad of ['javascript:alert(1)', '/admin-panel', 'https://', '', undefined, null]) expect(isWebAddress(bad), String(bad)).toBe(false)
})

describe('waitForPlan', () => {
  const sleep = () => Promise.resolve()

  it('an older plan with days left isn’t the one they just paid for', async () => {
    const old = details({ state: 'active', plan: null, cancelAtPeriodEnd: true })
    const read = vi.fn().mockResolvedValueOnce(old).mockResolvedValue(details({ state: 'active', plan: 'small' }))
    expect(await waitForPlan(read, { sleep })).toMatchObject({ plan: 'small' })
    expect(read).toHaveBeenCalledTimes(2)
  })

  it('stops as soon as the plan is there', async () => {
    const read = vi.fn().mockResolvedValueOnce(details()).mockResolvedValueOnce(details()).mockResolvedValue(details({ state: 'active', plan: 'small' }))
    expect(await waitForPlan(read, { sleep })).toMatchObject({ state: 'active' })
    expect(read).toHaveBeenCalledTimes(3)
  })

  it('gives up after about ten seconds, with the last answer', async () => {
    const waits: number[] = []
    const read = vi.fn().mockResolvedValue(details())
    expect(await waitForPlan(read, { sleep: async (ms) => { waits.push(ms) } })).toMatchObject({ state: 'trial' })
    const waited = waits.reduce((a, b) => a + b, 0)
    expect(waited).toBeGreaterThan(8_000)
    expect(waited).toBeLessThanOrEqual(10_000)
  })

  it('a read that fails is only a read that failed', async () => {
    const read = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(details({ state: 'active', plan: 'small' }))
    expect(await waitForPlan(read, { sleep })).toMatchObject({ state: 'active' })
    expect(await waitForPlan(vi.fn().mockRejectedValue(new Error('offline')), { sleep })).toBeNull()
  })

  it('stops when the page is left', async () => {
    const gone = new AbortController()
    const read = vi.fn().mockImplementation(async () => { gone.abort(); return details() })
    await waitForPlan(read, { sleep, signal: gone.signal })
    expect(read).toHaveBeenCalledTimes(1)
  })
})

describe('in Observe', () => {
  const school = { state: 'trial', plan: null, interval: null, currentPeriodEnd: null, trialEndsAt: iso('2027-02-06'), customMonthlyCents: null, exempt: false, students: 132 } as const

  it('one label and the facts under it', () => {
    expect(observeBilling(school, NOW)).toEqual({ label: 'Free trial', tone: 'neutral', facts: ['Trial ends February 6', '132 students, Medium'] })
    expect(observeBilling({ ...school, state: 'active', plan: 'small', interval: 'year', currentPeriodEnd: iso('2027-09-01'), students: 1 }, NOW))
      .toEqual({ label: 'Has a plan', tone: 'good', facts: ['Small', 'Paid to September 1', '1 student'] })
    expect(observeBilling({ ...school, state: 'past_due', plan: 'custom', interval: 'month', customMonthlyCents: 42_000, students: 340 }, NOW))
      .toMatchObject({ label: 'Payment failed', tone: 'bad', facts: ['Own price', '340 students', 'Price set for this school: $420 a month, for a new subscription'] })
    expect(observeBilling({ ...school, state: 'grace', trialEndsAt: iso('2027-01-20') }, NOW)).toMatchObject({ label: 'Trial ended', tone: 'warn', facts: ['Trial ended January 20', '132 students, Medium'] })
    expect(observeBilling({ ...school, state: 'read_only' }, NOW)).toMatchObject({ label: 'Read-only', tone: 'bad' })
    // Cancelled: no plan, and what was paid for.
    expect(observeBilling({ ...school, state: 'active', currentPeriodEnd: iso('2027-02-20') }, NOW)).toMatchObject({ label: 'Cancelled', tone: 'warn', facts: ['Paid to February 20', '132 students, Medium'] })
    expect(observeBilling({ ...school, state: 'read_only', currentPeriodEnd: iso('2027-01-10') }, NOW).facts).toContain('Paid to January 10')
    expect(observeBilling({ ...school, state: 'exempt', exempt: true }, NOW)).toEqual({ label: 'Never pays', tone: 'neutral', facts: ['132 students'] })
    expect(observeBilling({ ...school, students: 340 }, NOW).facts).toContain('340 students')
    expect(observeBilling({ ...school, customMonthlyCents: 42_000 }, NOW).facts).toContain('Price set for this school: $420 a month, for a new subscription')
  })

  it('what is charged is what Stripe charges, beside the price set for the school', () => {
    const custom = { ...school, state: 'active', plan: 'custom', interval: 'month', students: 340, currentPeriodEnd: iso('2027-02-20') } as const
    // The owner raised the price since: the subscription keeps its own.
    expect(observeBilling({ ...custom, customMonthlyCents: 50_000, charged: { amountCents: 42_000, interval: 'month', discountNote: null } }, NOW).facts)
      .toEqual(['Own price', 'Paying: $420 a month', 'Paid to February 20', '340 students', 'Price set for this school: $500 a month, for a new subscription'])
    // The amount is before the discount: never said as what they pay.
    expect(observeBilling({ ...custom, plan: 'medium', students: 60, charged: { amountCents: 17_900, interval: 'month', discountNote: '20% off for 3 months' } }, NOW).facts)
      .toContain('Paying: $179 a month, less a discount (20% off for 3 months)')
    // Not known: no guess from the list.
    for (const charged of [null, undefined]) expect(observeBilling({ ...custom, plan: 'medium', students: 60, charged }, NOW).facts.join()).not.toContain('$')
  })

  it('a plan chosen in the free trial has paid nothing yet', () => {
    const chosen = { ...school, state: 'active', plan: 'medium', interval: 'month', trialEndsAt: iso('2027-02-06'), currentPeriodEnd: iso('2027-02-20'), firstChargeOn: iso('2027-02-20'), charged: { amountCents: 17_900, interval: 'month', discountNote: null } } as const
    // Its first charge was moved in Stripe, so no date but the server's own says it.
    expect(observeBilling(chosen, NOW)).toEqual({ label: 'Plan chosen, first charge on February 20', tone: 'neutral', facts: ['Medium', 'Will pay: $179 a month', '132 students'] })
    expect(JSON.stringify(observeBilling(chosen, NOW))).not.toMatch(/Paying|Paid/)
    // The hour in which Stripe tries the card.
    expect(observeBilling({ ...chosen, firstChargeOn: iso('2027-01-23', '14:30') }, NOW).label).toBe('Plan chosen, first charge today')
    // Charged: the trial's end alone means nothing.
    for (const firstChargeOn of [null, undefined]) {
      expect(observeBilling({ ...chosen, firstChargeOn, currentPeriodEnd: iso('2027-02-06') }, NOW)).toMatchObject({ label: 'Has a plan', facts: ['Medium', 'Paying: $179 a month', 'Paid to February 6', '132 students'] })
    }
    expect(observeBilling({ ...school, plan: 'medium' }, NOW).facts).toContain('Cancelled its plan before it started')
  })

  it('a longer trial runs from its end, or from now once it is over', () => {
    const day = (ends: string | null, days: number, now = NOW) => { const date = trialEndAfter(ends, days, now); return date && billingDay(date, now) }
    expect(day(iso('2027-02-06'), 14)).toBe('February 20')
    expect(day(iso('2027-01-01'), 14)).toBe('February 6')
    expect(day(null, 1)).toBe('January 24')
    for (const days of [0, 91, 1.5, Number.NaN]) expect(day(null, days), String(days)).toBeNull()
  })

  it('counts the days of the calendar, also when the clocks change', () => {
    const day = (ends: string, days: number, now: string) => billingDay(trialEndAfter(ends, days, new Date(now))!, new Date(now))
    // A trial ends with its day in Toronto: March 1 at midnight, before the clocks go forward on the 14th.
    expect(day('2027-03-02T04:59:59.999Z', 14, iso('2027-02-20'))).toBe('March 15')
    expect(day('2027-03-02T04:59:59.999Z', 13, iso('2027-02-20'))).toBe('March 14')
    // And back, on November 7.
    expect(day('2027-11-02T03:59:59.999Z', 7, iso('2027-10-20'))).toBe('November 8')
  })

  it('reads a price typed in dollars', () => {
    expect(['420', '$420', '1,250.50', ' 420.5 ', '1', '80000'].map(centsFromDollars)).toEqual([42_000, 42_000, 125_050, 42_050, 100, 8_000_000])
    expect(CUSTOM_PRICE_RANGE).toBe('From $1 to $80,000')
    for (const typed of ['', 'free', '0', '0.99', '-5', '80000.01', '100000', '4.205', '4 20', '1e3']) expect(centsFromDollars(typed), typed).toBeNull()
  })
})
