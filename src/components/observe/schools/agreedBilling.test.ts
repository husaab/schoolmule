// The owner's side of billing a school from before plans: what its row says and
// offers, and what each dialog asks for before it does anything.
import { createElement, type FunctionComponent } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readDraft, type DraftTerm } from '@/lib/agreedPlan'
import type { ObserveSchoolBilling } from '@/services/types/billing'
import type { ObserveSchool } from '@/services/types/observeSchools'
import { EnforceForm, ScheduleForm, StartBillingForm, StopBillingForm, toFix, type FormProps } from './AgreedBillingForms'
import ScheduleEditor from './ScheduleEditor'
import SchoolPlanCell from './SchoolPlanCell'

const NOW = new Date('2027-02-10T15:00:00.000Z')
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW) })
afterEach(() => { vi.useRealTimers() })

const TERMS = [{ from: '2027-01', monthlyCents: 7_500 }, { from: '2027-07', monthlyCents: null }, { from: '2027-09', monthlyCents: 15_000 }]
const billing = (over: Partial<ObserveSchoolBilling> = {}): ObserveSchoolBilling => ({
  state: 'exempt', lastDay: null, readOnlyFrom: null, firstChargeOn: null, plan: null, interval: null, charged: null, everPaid: false, paidTo: null, currentPeriodEnd: null, pastDueSince: null, trialEndsAt: null,
  customMonthlyCents: null, exempt: false, students: 99, ownerSet: false, startedAt: null, terms: null, nextCharge: null, enforced: null, ...over,
})
const started = (over: Partial<ObserveSchoolBilling> = {}) => billing({
  state: 'active', plan: 'custom', interval: 'month', charged: { amountCents: 7_500, interval: 'month', discountNote: null }, everPaid: true, paidTo: '2027-03-01T14:00:00.000Z', ownerSet: true, startedAt: '2026-12-10T15:00:00.000Z', terms: TERMS,
  nextCharge: { on: '2027-03-01', monthlyCents: 7_500 }, enforced: false, ...over,
})
const school = (b: ObserveSchoolBilling, origin: 'founder' | 'self_serve' = 'founder') => ({ code: 'OAKRIDGE', name: 'Oak Ridge School', origin, billing: b }) as unknown as ObserveSchool
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')
const buttons = (html: string) => [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map(([, attributes, inside]) => text(inside).trim() + (/ disabled=""/.test(attributes) ? ' (off)' : ''))
const cell = (b: ObserveSchoolBilling, origin?: 'founder' | 'self_serve') => renderToStaticMarkup(createElement(SchoolPlanCell, { school: school(b, origin), onAction: () => {} }))
const form = (Form: FunctionComponent<FormProps>, b: ObserveSchoolBilling) => renderToStaticMarkup(createElement(Form, { school: school(b), billing: b, onClose: () => {}, onChanged: () => {} }))

describe('the school’s row', () => {
  it('nobody has started billing it: that can be done, or ruled out', () => {
    expect(text(cell(billing()))).toContain('Not billed 99 students')
    expect(buttons(cell(billing()))).toEqual(['Start billing', 'Mark as never billed'])
  })

  it('never billed: starting is off, and it says why', () => {
    const html = cell(billing({ exempt: true }))
    expect(text(html)).toContain('Never billed')
    expect(buttons(html)).toEqual(['Start billing (off)', 'Turn off “never billed”'])
    expect(html).toMatch(/aria-describedby="never-OAKRIDGE"/)
    expect(text(html)).toContain('To start billing, turn off “never billed” first.')
  })

  it('started: what was agreed, how it is paid, and what can be done', () => {
    const html = cell(started())
    expect(text(html)).toContain('Paying, paid to March 1 Agreed plan: $75 a month, next change July 2027')
    expect(buttons(html)).toEqual(['Edit schedule', 'Enforcement: off', 'Stop billing', 'Forget Stripe customer'])
    // Nothing of a trial, or of our own plans.
    expect(text(html)).not.toMatch(/trial|Set price|Medium|exempt/i)
  })

  it('a school that signed itself up keeps what it had', () => {
    expect(buttons(cell(billing({ state: 'trial', lastDay: '2027-02-20' }), 'self_serve'))).toEqual(['Extend trial', 'Set price', 'Make exempt', 'Forget Stripe customer'])
  })
})

describe('the dialogs', () => {
  it('start: a price, a month, what the school will read, and its code before the button works', () => {
    const html = form(StartBillingForm, billing())
    const said = text(html)
    for (const part of ['First month', 'Monthly price, CAD', 'Add a change', 'The school reads', 'Months before the card is added are not charged.', 'Type OAKRIDGE to confirm']) expect(said).toContain(part)
    expect(html).toContain('<option value="2027-03" selected="">March 2027</option>')
    expect(html).not.toContain('value="2027-01"')
    expect(buttons(html).at(-1)).toBe('Start billing (off)')
    // An empty price isn't called a mistake before anything was pressed.
    expect(said).not.toContain('Enter a monthly price')
  })

  it('the schedule: what is billed is locked, and saving waits for a change', () => {
    const said = text(form(ScheduleForm, started()))
    expect(said).toContain('February 2027 and what is before it can’t change. A new price counts from March 2027 or later.')
    expect(said).toContain('From January 2027: $75 a month Can’t change')
    expect(said).toContain('The school reads $75 a month plus HST until June 2027. Not billed in July and August 2027. $150 a month from September 2027.')
    expect(buttons(form(ScheduleForm, started())).at(-1)).toBe('Save schedule (off)')
    expect(form(ScheduleForm, started())).toContain('aria-label="Remove the change from July 2027"')
    expect(form(ScheduleForm, started())).not.toContain('Remove the change from January 2027')
  })

  it('stop: what it does to the plan and to the money, and the code', () => {
    const html = form(StopBillingForm, started())
    for (const part of ['Its plan is cancelled at once', 'Money already taken stays taken.', 'An invoice it still owes stays open in Stripe', 'Type OAKRIDGE to confirm']) expect(text(html)).toContain(part)
    expect(buttons(html).at(-1)).toBe('Stop billing (off)')
  })

  it('enforcement says what it does, each way', () => {
    expect(text(form(EnforceForm, started()))).toContain('With this on, the school becomes read-only 7 days after a missed payment, like new schools.')
    expect(text(form(EnforceForm, started({ enforced: true })))).toContain('the school is not made read-only')
  })

  it('and above the buttons, wherever the dialog is scrolled to', () => {
    const rows: DraftTerm[] = [{ id: 'first', from: '2027-03', billed: true, dollars: '' }, { id: 'a', from: '2027-07', billed: false, dollars: '' }]
    expect(toFix(rows, readDraft(rows, { now: NOW }).problems)).toBe('March 2027: Enter a monthly price from $1 to $80,000.')
    expect(toFix(rows, { all: 'Up to 24 lines.' })).toBe('Up to 24 lines.')
    expect(toFix(rows, {})).toBeNull()
  })

  it('what is wrong is said in its own row', () => {
    const rows: DraftTerm[] = [{ id: 'first', from: '2027-03', billed: true, dollars: '75' }, { id: 'a', from: '2027-07', billed: false, dollars: '' }, { id: 'b', from: '2027-09', billed: true, dollars: '0' }]
    const { terms, problems } = readDraft(rows, { now: NOW })
    const html = renderToStaticMarkup(createElement(ScheduleEditor, { rows, onChange: () => {}, problems, first: '2027-02', now: NOW, disabled: false }))
    expect(terms).toBeNull()
    expect(html.match(/Enter a monthly price from \$1 to \$80,000\./g)).toHaveLength(1)
    expect(html.indexOf('Enter a monthly price')).toBeGreaterThan(html.indexOf('Remove the change from September 2027'))
    // A month that isn't billed has no price to fill in.
    expect(html.match(/Monthly price, CAD/g)).toHaveLength(2)
  })
})
