import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { BillingDetails, BillingState, ObserveSchoolBilling, SchoolBilling } from '@/services/types/billing'
import { adminPanelNavFor } from './adminPanelNav'
import { adminToolsFor } from './adminTools'
import { PERMISSIONS } from './permissions'
import { trialLineFor } from './schoolSetup'
import {
  BILLING_PATH, BILLING_WEB_PATH, CUSTOM_PRICE_RANGE, PLANS, annualSaving, bannerFor, chargedPrice, billingPageShows, billingSummary, centsFromDollars, customAnnualCents, dayText, formatPrice,
  hasSubscription, isBillingPage, noticeShowsOn, observeBilling, planForStudents, planPrice, menuPath, planRange, priceProblem, showsOwnPrice, startingPrice, trialEndAfter, trialLinksToBilling, waitForPlan,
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
/** As the server sends it: `lastDay` is a day the school works all of, and what follows starts at the midnight after. */
const at = (state: BillingState, lastDay: string | null = null, over: Partial<SchoolBilling> = {}): SchoolBilling =>
  ({ state, lastDay, until: null, daysLeft: null, ending: false, firstChargeOn: null, readOnlyFrom: null, cancelledBeforeStart: false, chooseAgainFrom: null, ...over })
const admin = { isFullAdmin: true, now: NOW }
const staff = { isFullAdmin: false, now: NOW }
const family = { isFullAdmin: false, family: true, now: NOW }
const say = (b: SchoolBilling, viewer = admin as Parameters<typeof bannerFor>[1]) => bannerFor(b, viewer)?.text ?? null

describe('bannerFor', () => {
  it('counts a trial down from seven days', () => {
    expect([null, '2027-02-20', '2027-01-31'].map((day) => say(at('trial', day)))).toEqual([null, null, null])
    expect(say(at('trial', '2027-01-30'))).toBe('Your free trial ends in 7 days.')
    expect(say(at('trial', '2027-01-25'))).toBe('Your free trial ends in 2 days.')
    expect(say(at('trial', '2027-01-24'))).toBe('Your free trial ends tomorrow.')
    expect(say(at('trial', '2027-01-23'))).toBe('Your free trial ends today.')
  })

  it('names the last day the school works, to its last minute, on the school’s calendar', () => {
    // The last minute of January 23 in Toronto, already the 24th in UTC; then the midnight after.
    const last = { isFullAdmin: true, now: new Date('2027-01-24T04:59:30.000Z') }
    const after = { isFullAdmin: true, now: new Date('2027-01-24T05:00:00.000Z') }
    expect(say(at('trial', '2027-01-23'), last)).toBe('Your free trial ends today.')
    expect(say(at('trial', '2027-01-23'), after)).toBe('Your free trial has ended. Choose a plan to keep working.')
    expect(say(at('past_due', '2027-01-23'), last)).toBe("We couldn't take your payment. Update your card and pay today to keep working.")
    expect(say(at('grace', '2027-01-23'), { ...last, isFullAdmin: false })).toContain('SchoolMule works through today, then becomes read-only.')
  })

  it('a deadline is the last day, never the midnight read-only starts', () => {
    // The day the run found was named a day late or early (e2e, bug 1): works through February 6, read-only from the 7th.
    const by = { readOnlyFrom: '2027-02-07T05:00:00.000Z', until: '2027-02-07T04:59:59.999Z', daysLeft: 14 }
    expect(say(at('grace', '2027-02-06', by))).toBe('Your free trial has ended. Choose a plan by February 6 to keep working.')
    expect(say(at('past_due', '2027-02-06', by))).toBe("We couldn't take your payment. Update your card and pay by February 6 to keep working.")
    expect(say(at('grace', '2027-02-06', by), staff)).toBe("Your school's free trial has ended. SchoolMule works through February 6, then becomes read-only. Questions? Ask your school's administrator.")
    expect(say(at('past_due', '2027-02-06', by), staff)).toBe("Your school's plan needs attention by February 6. Ask your school's administrator.")
    for (const state of ['grace', 'past_due'] as const) for (const viewer of [admin, staff]) expect(say(at(state, '2027-02-06', by), viewer), state).not.toContain('February 7')
  })

  it('without a day it names none', () => {
    expect(say(at('grace'))).toBe('Your free trial has ended. Choose a plan to keep working.')
    expect(say(at('past_due'))).toBe("We couldn't take your payment. Update your card and pay to keep working.")
    expect(say(at('grace'), staff)).toBe("Your school's free trial has ended, and SchoolMule becomes read-only soon. Questions? Ask your school's administrator.")
  })

  it('a full admin gets the way to fix it', () => {
    const action = (b: SchoolBilling) => bannerFor(b, admin)?.action
    expect(action(at('trial', '2027-01-28'))).toEqual({ href: BILLING_PATH, label: 'Choose a plan' })
    expect(action(at('grace', '2027-02-06'))).toEqual({ href: BILLING_PATH, label: 'Choose a plan' })
    expect(action(at('past_due', '2027-02-06'))).toEqual({ href: BILLING_PATH, label: 'Update your card' })
    // Its plan ended, or its card failed: the page says which.
    expect(action(at('read_only'))).toEqual({ href: BILLING_PATH, label: 'Open Plan and billing' })
  })

  it('a plan cancelled before it started: to the page, and never "Choose a plan"', () => {
    const cancelled = { cancelledBeforeStart: true, chooseAgainFrom: '2027-01-29' }
    const open = { href: BILLING_PATH, label: 'Open Plan and billing' }
    expect(bannerFor(at('trial', '2027-01-28', cancelled), admin)).toEqual({ tone: 'info', text: 'Your plan was cancelled before it started. Your free trial ends in 5 days.', action: open })
    expect(bannerFor(at('grace', '2027-02-04', cancelled), admin)).toEqual({ tone: 'warning', text: 'Your plan was cancelled before it started. SchoolMule works through February 4, then becomes read-only.', action: open })
    // The owner moved the first charge past the trial.
    expect(bannerFor(at('active', '2027-01-28', { ...cancelled, ending: true }), admin)).toMatchObject({ text: 'Your plan was cancelled before it started. SchoolMule works through January 28, then becomes read-only.', action: open })
    expect(bannerFor(at('trial', '2027-02-20', cancelled), admin)).toBeNull()
    // Nobody else can do anything about it, or is told what was chosen.
    expect(bannerFor(at('trial', '2027-01-28', cancelled), staff)).toEqual({ tone: 'info', text: "Your school's free trial ends in 5 days. Questions? Ask your school's administrator.", action: null })
    expect(bannerFor(at('trial', '2027-01-28', cancelled), family)).toBeNull()
  })

  it('other staff are told who to ask, never what went wrong with the money', () => {
    for (const b of [at('trial', '2027-01-28'), at('grace', '2027-02-06'), at('past_due', '2027-02-06'), at('read_only')]) {
      const banner = bannerFor(b, staff)
      expect(banner?.text, b.state).toMatch(/[Aa]sk your school's administrator\.$/)
      expect(banner?.text, b.state).not.toMatch(/card|payment|\$/)
      expect(banner?.action, b.state).toBeNull()
    }
    expect(say(at('trial', '2027-01-24'), staff)).toBe("Your school's free trial ends tomorrow. Questions? Ask your school's administrator.")
  })

  it('families hear only that it is read-only', () => {
    for (const b of [at('trial', '2027-01-24'), at('grace', '2027-02-06'), at('past_due', '2027-02-06'), at('active')]) expect(bannerFor(b, family), b.state).toBeNull()
    expect(bannerFor(at('read_only'), family)).toEqual({ tone: 'info', text: "Your school's SchoolMule is read-only for now. You can still see everything.", action: null })
  })

  it('a cancelled plan says when it ends, from seven days out, to full admins only', () => {
    const ending = (lastDay: string, readOnlyFrom: string | null = null) => at('active', lastDay, { ending: true, readOnlyFrom })
    expect(say(ending('2027-02-20'))).toBeNull()
    expect(say(ending('2027-01-31'))).toBeNull()
    expect(bannerFor(ending('2027-01-30', '2027-01-31T05:00:00.000Z'), admin)).toEqual({
      tone: 'info', text: 'Your plan ends on January 30. After that SchoolMule is read-only until you choose a plan.', action: { href: BILLING_PATH, label: 'Open Plan and billing' },
    })
    expect(say(ending('2027-01-23'))).toBe('Your plan ends today. After that SchoolMule is read-only until you choose a plan.')
    expect(say(ending('2027-01-22'))).toBe('Your plan has ended. Choose a plan to keep working.')
    for (const viewer of [staff, family]) expect(say(ending('2027-01-24'), viewer)).toBeNull()
    // Trial days that outlast what was paid for: read-only starts later, at the midnight that begins February 7.
    expect(say(ending('2027-01-30', '2027-02-07T05:00:00.000Z'))).toBe('Your plan ends on January 30. SchoolMule becomes read-only on February 7 unless you choose a plan.')
    expect(say(at('active', null, { ending: true }))).toBeNull()
    expect(say(at('active', '2027-01-24'))).toBeNull()
  })

  it('gets stronger as it matters more', () => {
    expect([at('trial', '2027-01-28'), at('grace', '2027-02-06'), at('past_due', '2027-02-06'), at('read_only')].map((b) => bannerFor(b, admin)?.tone))
      .toEqual(['info', 'warning', 'warning', 'stopped'])
  })

  it('a school with an agreed plan: to its full administrators only, calm, and no word of read-only', () => {
    const agreed = (state: BillingState, lastDay: string | null = null) => at(state, lastDay, { ownerSet: true })
    expect(bannerFor(agreed('invited'), admin)).toEqual({ tone: 'info', text: "Set up payment for your school's plan.", action: { href: BILLING_PATH, label: 'Set up payment' } })
    expect(bannerFor(agreed('payment_failed'), admin)).toEqual({ tone: 'info', text: "We couldn't take your school's payment. Update your card.", action: { href: BILLING_PATH, label: 'Update your card' } })
    expect(bannerFor(agreed('active'), admin)).toBeNull()
    for (const state of ['invited', 'payment_failed', 'past_due', 'active'] as const) for (const viewer of [staff, family]) expect(bannerFor(agreed(state, '2027-02-06'), viewer), state).toBeNull()
    // Only one that is held to paying has a day, and then the ordinary words once it is read-only.
    expect(bannerFor(agreed('invited', '2027-02-06'), admin)).toMatchObject({ tone: 'warning', text: "Set up payment for your school's plan by February 6 to keep working." })
    expect(say(agreed('past_due', '2027-02-06'))).toBe("We couldn't take your payment. Update your card and pay by February 6 to keep working.")
    expect(bannerFor(agreed('read_only'), staff)?.tone).toBe('stopped')
    expect(bannerFor(agreed('read_only'), family)).not.toBeNull()
  })

  it('is nothing for a plan chosen in the free trial, however close its first charge is', () => {
    for (const viewer of [admin, staff, family]) expect(bannerFor(at('active', null, { firstChargeOn: iso('2027-01-24') }), viewer)).toBeNull()
  })

  it('is nothing for a school that pays, never pays, or whose server doesn’t say', () => {
    for (const viewer of [admin, staff, family]) for (const b of [at('active'), at('exempt'), null, undefined]) expect(bannerFor(b, viewer)).toBeNull()
  })

  it('never shows a day it can’t read, or uses a dash; a session kept by an older page has no days', () => {
    for (const state of ['trial', 'grace', 'past_due', 'read_only'] as const) for (const viewer of [admin, staff]) {
      for (const b of [at(state, 'soon'), { state, until: null, daysLeft: null } as SchoolBilling]) expect(say(b, viewer) ?? '', state).not.toMatch(/Invalid|NaN|undefined|null|—/)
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
  enabled: true, state: 'trial', plan: null, interval: null, charged: null, until: '2027-02-07T04:59:59.999Z', lastDay: '2027-02-06', daysLeft: 14,
  trialEndsAt: '2027-02-07T04:59:59.999Z', graceEndsAt: '2027-02-14T04:59:59.999Z', readOnlyFrom: '2027-02-14T05:00:00.000Z',
  currentPeriodEnd: null, cancelAtPeriodEnd: false, ending: false, firstChargeOn: null, cancelledBeforeStart: false, chooseAgainFrom: null,
  pastDueSince: null, students: 132, recommendedPlan: 'medium', overPlan: false, customMonthlyCents: null,
  publishableKey: 'pk_test_x', taxOn: false, paymentMethod: null, openInvoice: null, details: null, creditCents: 0, stripeAnswered: true, cancelEnds: null, cancelWouldEndOn: null, chargePending: false,
  ownerSet: false, terms: null, nextCharge: null, dueAtSetupCents: null, enforced: null,
  can: { setUpPayment: false, choosePlan: true, changePlan: false, cancel: false, resume: false, updateCard: false, payNow: false, editDetails: false },
  plans: PLANS.map((p) => ({ ...p })), taxNote: 'Plus applicable taxes.', ...over,
})

describe('billingPageShows', () => {
  it('goes by the session until the page has asked', () => {
    expect(billingPageShows({ ...fullAdmin, schoolBilling: at('trial', '2027-02-06') })).toBe(true)
    expect(billingPageShows({ ...fullAdmin, schoolBilling: at('active') })).toBe(true)
    // A school from before plans, plans switched off, an older server: nothing.
    // A school the owner agreed a price with has the page; one he has not started billing for has no session of its bill, and no page.
    for (const state of ['invited', 'payment_failed', 'active'] as const) expect(billingPageShows({ ...fullAdmin, schoolBilling: at(state, null, { ownerSet: true }) }), state).toBe(true)
    for (const schoolBilling of [null, undefined, at('exempt')]) expect(billingPageShows({ ...fullAdmin, schoolBilling })).toBe(false)
  })

  it('then by the answer', () => {
    const user = { ...fullAdmin, schoolBilling: at('trial', '2027-02-06') }
    expect(billingPageShows(user, details())).toBe(true)
    expect(billingPageShows(user, details({ state: 'exempt' }))).toBe(false)
    expect(billingPageShows(user, { enabled: false })).toBe(false)
  })

  it('is for full admins only', () => {
    const schoolBilling = at('grace', '2027-02-06')
    expect(billingPageShows({ role: 'ADMIN', isFullAdmin: false, permissions: ['school_setup', 'finance'], schoolBilling })).toBe(false)
    for (const role of ['TEACHER', 'PARENT', 'STUDENT']) expect(billingPageShows({ role, schoolBilling }, details()), role).toBe(false)
  })

  it('and so is the trial line’s link', () => {
    expect(trialLinksToBilling({ ...fullAdmin, schoolBilling: at('trial', '2027-02-06') })).toBe(true)
    expect(trialLinksToBilling({ ...fullAdmin, schoolBilling: null })).toBe(false)
  })
})

describe('billingSummary', () => {
  const said = (over: Partial<BillingDetails>, now = NOW) => billingSummary(details(over), now)

  it('a trial, with the day it ends and what choosing now means', () => {
    expect(said({}).title).toBe('Your free trial ends in 14 days, on February 6.')
    expect(said({ lastDay: '2027-01-24' }).title).toBe('Your free trial ends tomorrow, January 24.')
    expect(said({ lastDay: '2027-01-23' }).title).toBe('Your free trial ends today.')
    // The first charge waits for the trial's end, unless Stripe has too little time left to wait.
    expect(said({}).text).toBe("Choose a plan whenever you are ready. Your card isn't charged until your free trial ends.")
    for (const lastDay of ['2027-01-25', '2027-01-24', null]) {
      expect(said({ lastDay }).text, String(lastDay)).toBe('Choose a plan to carry on. The payment form says when your card is charged before you pay.')
    }
  })

  it('the week after', () => {
    expect(said({ state: 'grace', lastDay: '2027-01-29', graceEndsAt: '2027-01-30T04:59:59.999Z', readOnlyFrom: '2027-01-30T05:00:00.000Z' })).toEqual({
      title: 'Your free trial has ended. Choose a plan by January 29 to keep working.',
      text: 'After that SchoolMule is read-only until you do. Nothing is deleted.',
    })
  })

  it('read-only, for the reason it is', () => {
    // From the midnight after the week that follows the trial: the trial ran out, also when a plan was cancelled in it.
    for (const currentPeriodEnd of [null, iso('2027-01-13')]) {
      expect(said({ state: 'read_only', lastDay: null, currentPeriodEnd, graceEndsAt: '2027-01-21T04:59:59.999Z', readOnlyFrom: '2027-01-21T05:00:00.000Z' }).title)
        .toBe('Your free trial has ended, so SchoolMule is read-only. Choose a plan to carry on.')
    }
    // The server takes the plan away once its subscription has ended; what was paid for stays.
    expect(said({ state: 'read_only', lastDay: null, currentPeriodEnd: iso('2027-01-20'), graceEndsAt: '2026-10-01T03:59:59.999Z', readOnlyFrom: '2027-01-21T05:00:00.000Z' }).title)
      .toBe('Your plan has ended, so SchoolMule is read-only. Choose a plan to carry on.')
    // Stripe gave up on the card: the subscription is still there.
    expect(said({ state: 'read_only', lastDay: null, plan: 'medium', interval: 'month', pastDueSince: iso('2027-01-10'), currentPeriodEnd: iso('2027-01-20') }).title)
      .toBe("We couldn't take your payment, so SchoolMule is read-only. Update your card and pay to carry on.")
    expect(said({ state: 'read_only' }).text)
      .toBe("Everyone can still see everything. Nothing has been deleted. While read-only, your school's sign-up page, forms and shop are closed and Muley is off.")
  })

  it('a plan, and when it renews or ends', () => {
    const paying = { state: 'active', plan: 'medium', interval: 'month', currentPeriodEnd: iso('2027-02-20'), lastDay: null, readOnlyFrom: null } as const
    expect(said(paying)).toEqual({ title: "You're on the Medium plan.", text: 'It renews on February 20.' })
    expect(said({ ...paying, interval: 'year', currentPeriodEnd: iso('2028-01-20') }).text).toBe('It renews on January 20, 2028.')
    expect(said({ ...paying, plan: 'custom' }).title).toBe("You're on your school's custom plan.")
    expect(said({ ...paying, currentPeriodEnd: null }).text).toBeNull()

    const ending = { ...paying, cancelAtPeriodEnd: true, ending: true, lastDay: '2027-02-20', readOnlyFrom: '2027-02-21T05:00:00.000Z' }
    expect(said(ending)).toEqual({ title: 'Your Medium plan ends on February 20.', text: 'After that SchoolMule is read-only until you choose a plan. To keep it, press Keep my plan.' })
    expect(said({ ...ending, lastDay: '2027-01-23' }).title).toBe('Your Medium plan ends today.')
    // Cancelled in Stripe for a day sooner than the period's end: the day is the server's.
    expect(said({ ...ending, lastDay: '2027-02-10' }).title).toBe('Your Medium plan ends on February 10.')
    // Trial days that run past what was paid for still count.
    expect(said({ ...ending, readOnlyFrom: '2027-03-02T05:00:00.000Z' }).text).toBe('SchoolMule becomes read-only on March 2 unless you choose a plan. To keep this one, press Keep my plan.')
    // Already ended in Stripe, with days left: there is nothing to keep, so they choose again.
    expect(said({ ...ending, plan: null, interval: null })).toEqual({ title: 'Your plan ends on February 20.', text: 'After that SchoolMule is read-only. Choose a plan to carry on without a break.' })
  })

  it('a plan chosen in the free trial: when it starts, and what is charged then', () => {
    const chosen = { state: 'active', plan: 'medium', interval: 'month', lastDay: null, currentPeriodEnd: iso('2027-03-14'), firstChargeOn: iso('2027-03-14'), readOnlyFrom: null, charged: { amountCents: 17_900, interval: 'month', discountNote: null } } as const
    expect(said(chosen)).toEqual({ title: 'Your plan starts on March 14.', text: 'Your card will be charged $179 then, plus applicable taxes.' })
    // On the day itself, and in the hour in which Stripe charges the card: no "then" after "today".
    for (const firstChargeOn of ['2027-01-24T04:59:59.000Z', iso('2027-01-23', '14:30')]) {
      expect(said({ ...chosen, firstChargeOn })).toEqual({ title: 'Your plan starts today.', text: 'Your card will be charged $179, plus applicable taxes.' })
    }
    expect(said({ ...chosen, charged: { ...chosen.charged, discountNote: '20% off for 3 months' } }).text)
      .toBe('Your card will be charged $179 then, less your discount (20% off for 3 months), plus applicable taxes.')
    // Not known: never a price of ours.
    expect(said({ ...chosen, charged: null }).text).toBe('Your card will be charged then.')
  })

  it('a plan cancelled before it started: the trial goes on', () => {
    const cancelled = { plan: 'medium', interval: 'month', cancelAtPeriodEnd: true, cancelledBeforeStart: true, chooseAgainFrom: '2027-02-07', currentPeriodEnd: iso('2027-02-06') } as const
    expect(said({ ...cancelled, state: 'trial' })).toEqual({ title: 'Your plan was cancelled before it started.', text: 'Your free trial runs through February 6.' })
    expect(said({ ...cancelled, state: 'trial', lastDay: '2027-01-23' }).text).toBe('Your free trial runs through today.')
    expect(said({ ...cancelled, state: 'grace', lastDay: '2027-01-29' })).toEqual({ title: 'Your plan was cancelled before it started.', text: 'Your free trial has ended. SchoolMule works through January 29, then becomes read-only.' })
    expect(said({ ...cancelled, state: 'active', ending: true, lastDay: '2027-02-20' }).text).toBe('SchoolMule works through February 20, then becomes read-only.')
  })

  it('a date says its year only when it is most of a year away', () => {
    const now = new Date(iso('2026-12-30'))
    expect(said({ state: 'grace', lastDay: '2027-01-03' }, now).title).toContain('by January 3 to')
    expect(say(at('grace', '2027-01-03'), { isFullAdmin: true, now })).toContain('by January 3 to')
  })

  it('a payment that failed', () => {
    // The card's last day, not the midnight read-only starts.
    expect(said({ state: 'past_due', plan: 'medium', interval: 'month', pastDueSince: iso('2027-01-20'), lastDay: '2027-01-27', readOnlyFrom: '2027-01-28T05:00:00.000Z' })).toEqual({
      title: "We couldn't take your payment. Update your card and pay by January 27 to keep working.",
      text: 'After that SchoolMule is read-only until it is paid. Nothing is deleted.',
    })
  })

  it('has words for every state, whatever is missing', () => {
    const states: BillingState[] = ['exempt', 'trial', 'grace', 'read_only', 'active', 'past_due']
    for (const state of states) for (const over of [{}, { ending: true }, { cancelledBeforeStart: true }]) {
      const { title, text } = said({ state, lastDay: null, until: null, trialEndsAt: null, graceEndsAt: null, readOnlyFrom: null, ...over })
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
  it('something to manage for a plan that is running or waiting for a payment, and plans for everyone else', () => {
    expect(hasSubscription(details({ state: 'active', plan: 'small' }))).toBe(true)
    expect(hasSubscription(details({ state: 'past_due', plan: 'small', pastDueSince: iso('2027-01-20') }))).toBe(true)
    expect(hasSubscription(details({ state: 'read_only', plan: 'small', pastDueSince: iso('2027-01-10') }))).toBe(true)
    // Unpaid for longer, and Stripe still has it: a second one would be refused.
    expect(hasSubscription(details({ state: 'read_only', plan: 'small', currentPeriodEnd: iso('2027-01-01') }))).toBe(true)
    // It ended, now or at the end of what was paid for: they choose again.
    expect(hasSubscription(details({ state: 'read_only', plan: null, currentPeriodEnd: iso('2027-01-01') }))).toBe(false)
    expect(hasSubscription(details({ state: 'active', plan: null, ending: true, cancelAtPeriodEnd: true, currentPeriodEnd: iso('2027-02-20') }))).toBe(false)
    for (const state of ['trial', 'grace', 'read_only'] as const) expect(hasSubscription(details({ state })), state).toBe(false)
  })

  it('the school’s own price when it has one, or is over 300 students', () => {
    expect(showsOwnPrice(details())).toBe(false)
    expect(showsOwnPrice(details({ students: 340, recommendedPlan: 'custom' }))).toBe(true)
    expect(showsOwnPrice(details({ customMonthlyCents: 42_000 }))).toBe(true)
  })
})

it('a school from before plans that nobody has started billing for: no line, no page, no way in from a menu', () => {
  // The session says nothing (null), and the page's own answer says that it pays nothing.
  const principal = { ...fullAdmin, schoolBilling: null, schoolTrialEndsAt: null }
  for (const viewer of [admin, staff, family]) expect(bannerFor(principal.schoolBilling, viewer)).toBeNull()
  expect(billingPageShows(principal)).toBe(false)
  expect(billingPageShows(principal, details({ state: 'exempt', ownerSet: false }))).toBe(false)
  const menu = JSON.stringify([adminPanelNavFor(principal, { billing: billingPageShows(principal) }), adminToolsFor(principal, { billing: billingPageShows(principal) })])
  expect(menu).not.toContain(BILLING_PATH)
  expect(trialLineFor(principal, NOW)).toBeNull()
  // The same person, once billing is started.
  const started = { ...principal, schoolBilling: at('invited', null, { ownerSet: true }) }
  expect(JSON.stringify(adminPanelNavFor(started, { billing: billingPageShows(started) }))).toContain(BILLING_PATH)
  expect(trialLineFor(started, NOW)).toBeNull()
})

it('the billing page has a second address, which no app claims', () => {
  // A bank or an email that opens /admin-panel/billing on a phone opens the SchoolMule app instead.
  expect([isBillingPage('/admin-panel/billing'), isBillingPage(BILLING_WEB_PATH), isBillingPage('/admin-panel'), isBillingPage('/billing/x')]).toEqual([true, true, false, false])
  // The menu marks the page's own entry at both.
  expect(['/billing', '/admin-panel/billing', '/billing/x', '/admin-panel'].map(menuPath)).toEqual(['/admin-panel/billing', '/admin-panel/billing', '/billing/x', '/admin-panel'])
  const apple = JSON.parse(readFileSync('public/.well-known/apple-app-site-association', 'utf8')) as { applinks: { details: { components: { '/': string }[] }[] } }
  const claimed = apple.applinks.details.flatMap((d) => d.components.map((c) => c['/']))
  const claims = (path: string) => claimed.some((c) => (c.endsWith('*') ? path.startsWith(c.slice(0, -1)) : c === path))
  expect([claims(BILLING_PATH), claims(BILLING_WEB_PATH), claims(`${BILLING_WEB_PATH}/`)]).toEqual([true, false, false])
})

describe('waitForPlan', () => {
  const sleep = () => Promise.resolve()

  it('an older plan with days left isn’t the one they just paid for', async () => {
    const old = details({ state: 'active', plan: null, ending: true })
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
  const school: ObserveSchoolBilling = {
    state: 'trial', lastDay: '2027-02-06', readOnlyFrom: '2027-02-14T05:00:00.000Z', firstChargeOn: null, plan: null, interval: null, charged: null, everPaid: false, paidTo: null,
    currentPeriodEnd: null, pastDueSince: null, trialEndsAt: '2027-02-07T04:59:59.999Z', customMonthlyCents: null, exempt: false, students: 132, ownerSet: false, startedAt: null, terms: null, nextCharge: null, enforced: null,
  }
  const monthly = (amountCents: number, discountNote: string | null = null) => ({ amountCents, interval: 'month', discountNote })
  const paying: ObserveSchoolBilling = { ...school, state: 'active', lastDay: null, readOnlyFrom: null, plan: 'medium', interval: 'month', charged: monthly(17_900), everPaid: true, paidTo: iso('2027-02-20'), currentPeriodEnd: iso('2027-02-20'), students: 60 }
  const seen = (b: Partial<ObserveSchoolBilling>, from = school) => observeBilling({ ...from, ...b }, NOW)

  it('a school on its trial, and after it', () => {
    expect(seen({})).toEqual({ label: 'Free trial', tone: 'neutral', facts: ['Ends February 6', '132 students, Medium'] })
    expect(seen({ plan: 'medium' }).facts).toEqual(['Ends February 6', 'Cancelled its plan before it started', '132 students, Medium'])
    expect(seen({ state: 'grace', lastDay: '2027-01-29' })).toEqual({ label: 'Trial ended', tone: 'warn', facts: ['Works through January 29', '132 students, Medium'] })
    expect(seen({ state: 'read_only', lastDay: null, trialEndsAt: '2027-01-10T04:59:59.999Z' })).toEqual({ label: 'Read-only', tone: 'bad', facts: ['Trial ended January 9', '132 students, Medium'] })
    expect(seen({ state: 'exempt', exempt: true, lastDay: null })).toEqual({ label: 'Never billed', tone: 'neutral', facts: ['132 students'] })
    // A founder school whose billing nobody has started, or decided against.
    expect(seen({ state: 'exempt', lastDay: null, trialEndsAt: null })).toEqual({ label: 'Not billed', tone: 'neutral', facts: ['132 students'] })
    expect(seen({ students: 340 }).facts).toContain('340 students')
    expect(seen({ students: 1 }).facts).toContain('1 student, Small')
  })

  it('one that pays: what Stripe charges, and to when it is paid', () => {
    expect(seen({}, paying)).toEqual({ label: 'Has a plan', tone: 'good', facts: ['Medium', 'Paying: $179 a month, paid to February 20', '60 students'] })
    // The amount is before the discount: never said as what they pay.
    expect(seen({ charged: monthly(17_900, '20% off for 3 months') }, paying).facts).toContain('Paying: $179 a month, less a discount (20% off for 3 months), paid to February 20')
    // Stripe moves its own period on when it sends an invoice, paid or not: that date is never shown.
    expect(seen({ currentPeriodEnd: iso('2027-03-20') }, paying).facts).toContain('Paying: $179 a month, paid to February 20')
    // Not known: no guess from the list.
    expect(seen({ charged: null }, paying).facts).toEqual(['Medium', 'Paid to February 20', '60 students'])
    expect(seen({ lastDay: '2027-02-20' }, paying)).toEqual({ label: 'Cancelled, works through February 20', tone: 'warn', facts: ['Medium', '60 students'] })
  })

  it('never "Paying" or "Paid to" for one that has not paid, or whose payment failed', () => {
    const failed = { state: 'past_due', lastDay: '2027-01-29', pastDueSince: iso('2027-01-22'), currentPeriodEnd: iso('2027-02-20') } as const
    const cases = {
      renewalFailed: seen(failed, paying),
      firstChargeFailed: seen({ ...failed, everPaid: false, paidTo: null }, paying),
      readOnlyOverTheCard: seen({ state: 'read_only', lastDay: null }, paying),
      chosenInTheTrial: seen({ firstChargeOn: iso('2027-02-06'), everPaid: false, paidTo: null }, paying),
      theHourBeforeTheCardIsTried: seen({ everPaid: false, paidTo: null }, paying),
      endedInStripe: seen({ state: 'read_only', lastDay: null, plan: null, charged: null }, paying),
    }
    for (const [name, answer] of Object.entries(cases)) expect(JSON.stringify(answer), name).not.toMatch(/Paying|[Pp]aid to/)
    expect(cases.renewalFailed).toEqual({ label: 'Payment failed on January 22, card to be updated by January 29', tone: 'bad', facts: ['Medium', 'Price: $179 a month', '60 students'] })
    expect(cases.firstChargeFailed).toEqual(cases.renewalFailed)
    expect(cases.readOnlyOverTheCard).toEqual({ label: 'Read-only', tone: 'bad', facts: ['Medium', 'Its payment failed', '60 students'] })
    expect(cases.chosenInTheTrial).toEqual({ label: 'Plan chosen, first charge on February 6', tone: 'neutral', facts: ['Medium', 'Will pay: $179 a month', '60 students'] })
    expect(cases.theHourBeforeTheCardIsTried).toEqual({ label: 'Plan chosen, not paid yet', tone: 'neutral', facts: ['Medium', 'Will pay: $179 a month', '60 students'] })
    expect(cases.endedInStripe.facts).toEqual(['Last paid period ended February 20', '60 students, Medium'])
    expect(seen({ firstChargeOn: iso('2027-01-23', '14:30'), everPaid: false, paidTo: null }, paying).label).toBe('Plan chosen, first charge today')
  })

  it('a price of its own: one name, and said once when it is what it pays', () => {
    const own = { plan: 'custom', customMonthlyCents: 42_000, students: 340 } as const
    expect(seen({ ...own, charged: monthly(42_000) }, paying).facts).toEqual(['Custom plan', 'Paying: $420 a month, paid to February 20', '340 students'])
    expect(seen({ ...own, interval: 'year', charged: { amountCents: 420_000, interval: 'year', discountNote: null } }, paying).facts).not.toContain('Price set for this school: $420 a month, for a new subscription')
    // Raised since: the subscription keeps its own.
    expect(seen({ ...own, customMonthlyCents: 50_000, charged: monthly(42_000) }, paying).facts)
      .toEqual(['Custom plan', 'Paying: $420 a month, paid to February 20', '340 students', 'Price set for this school: $500 a month, for a new subscription'])
    // The same amount by chance, on a listed plan, says nothing about it.
    expect(seen({ customMonthlyCents: 17_900 }, paying).facts).toContain('Price set for this school: $179 a month, for a new subscription')
    expect(seen({ customMonthlyCents: 42_000 }).facts).toContain('Price set for this school: $420 a month, for a new subscription')
  })

  it('a longer trial runs from its end, or from now once it is over', () => {
    const day = (ends: string | null, days: number) => { const last = trialEndAfter(ends, days, NOW); return last && dayText(last, NOW) }
    expect(day(iso('2027-02-06'), 14)).toBe('February 20')
    expect(day(iso('2027-01-01'), 14)).toBe('February 6')
    expect(day(null, 1)).toBe('January 24')
    for (const days of [0, 91, 1.5, Number.NaN]) expect(day(null, days), String(days)).toBeNull()
  })

  it('counts the days of the calendar, also when the clocks change', () => {
    const day = (ends: string, days: number, now: string) => dayText(trialEndAfter(ends, days, new Date(now))!, new Date(now))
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

    // A comma is only ever a thousands separator: "75,00" is 75 dollars to whoever typed it, and must never be 7,500.
    expect(['1,500', '1,500.50', '$12,345', '80,000'].map(centsFromDollars)).toEqual([150_000, 150_050, 1_234_500, 8_000_000])
    for (const typed of ['75,00', '1,50', '1,2345', '0,500', '12,34,567', '1500,00', ',500', '75,', '1,500,5']) {
      expect(centsFromDollars(typed), typed).toBeNull()
      expect(priceProblem(typed), typed).toBe('Type the price like 75 or 75.50.')
    }
    for (const typed of ['free', '4.205', '4 20', '1e3']) expect(priceProblem(typed), typed).toBe('Type the price like 75 or 75.50.')
    for (const typed of ['', '0', '0.99', '80000.01']) expect(priceProblem(typed), typed).toBe('Enter a monthly price from $1 to $80,000.')
    for (const typed of ['75', '75.50', '1,500']) expect(priceProblem(typed), typed).toBeNull()
  })
})
