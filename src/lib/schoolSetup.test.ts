import { describe, expect, it } from 'vitest'
import { PERMISSIONS, type AccessUser } from './permissions'
import { getStartedShows, nextPeople, readyTitle, setupComplete, setupRows, signupPath, trialLabel, trialLineFor } from './schoolSetup'
import type { BillingState } from '@/services/types/billing'
import type { SchoolSetup } from '@/services/types/schoolSetup'

const fresh: SchoolSetup = {
  school: {
    code: 'MAPLEGROVE',
    name: 'Maple Grove Academy',
    linkName: 'maplegrove',
    signupUrl: 'https://schoolmule.test/signup/maplegrove',
    logoUrl: null,
    origin: 'self_serve',
    trialEndsAt: '2027-01-28T15:00:00.000Z',
    listed: false,
  },
  steps: { password: false, students: 0, staff: 0, shared: false, logo: false },
  open: true,
  features: { listImport: false },
}
const withSteps = (steps: Partial<SchoolSetup['steps']>): SchoolSetup => ({ ...fresh, steps: { ...fresh.steps, ...steps } })
const allDone = withSteps({ password: true, students: 42, staff: 3, shared: true, logo: true })

describe('setupRows', () => {
  it('a fresh school has only itself done', () => {
    const rows = setupRows(fresh)
    expect(rows.map((r) => r.id)).toEqual(['password', 'school', 'students', 'staff', 'share', 'logo'])
    expect(rows.filter((r) => r.done).map((r) => r.id)).toEqual(['school'])
    expect(rows.map((r) => r.label)).toEqual([
      'Choose a password', 'Create your school', 'Add your students', 'Invite your staff', 'Share your sign-up page', 'Add your logo',
    ])
    for (const r of rows) expect(r.detail, r.id).not.toBe('')
    expect(setupComplete(fresh)).toBe(false)
  })

  it('has no password row for someone who has one', () => {
    expect(setupRows(withSteps({ password: true })).map((r) => r.id)).toEqual(['school', 'students', 'staff', 'share', 'logo'])
  })

  it('ticks every row once all of it is done, and counts people in words', () => {
    const rows = setupRows(allDone)
    expect(rows.every((r) => r.done)).toBe(true)
    expect(setupComplete(allDone)).toBe(true)
    const detail = (setup: SchoolSetup, id: string) => setupRows(setup).find((r) => r.id === id)?.detail
    expect(detail(allDone, 'students')).toBe('42 students added')
    expect(detail(allDone, 'staff')).toBe('3 people added')
    expect(detail(withSteps({ students: 1, staff: 1 }), 'students')).toBe('1 student added')
    expect(detail(withSteps({ students: 1, staff: 1 }), 'staff')).toBe('1 person added')
  })

  it('sends only the rows with a page of their own somewhere else', () => {
    const hrefs = Object.fromEntries(setupRows(fresh).map((r) => [r.id, r.href]))
    expect(hrefs).toEqual({
      password: undefined, school: undefined, students: '/students', staff: '/admin-panel/users', share: undefined, logo: undefined,
    })
  })
})

describe('nextPeople', () => {
  it('students first, then staff, then nobody', () => {
    expect(nextPeople(fresh)).toBe('students')
    expect(nextPeople(withSteps({ students: 5 }))).toBe('staff')
    expect(nextPeople(withSteps({ staff: 2 }))).toBe('students')
    expect(nextPeople(allDone)).toBeNull()
  })
})

describe('trialLabel', () => {
  const ends = '2027-01-28T15:00:00.000Z' // 10:00 in Toronto

  it('counts whole days on the school’s calendar', () => {
    expect(trialLabel(ends, new Date('2026-12-29T15:00:00.000Z'))).toBe('Free trial · 30 days left')
    // The evening before, less than a day away.
    expect(trialLabel(ends, new Date('2027-01-28T02:00:00.000Z'))).toBe('Free trial · 1 day left')
    // Already the 27th in UTC, still the 26th in Toronto.
    expect(trialLabel(ends, new Date('2027-01-27T03:00:00.000Z'))).toBe('Free trial · 2 days left')
  })

  it('says so on the last day and after', () => {
    expect(trialLabel(ends, new Date('2027-01-28T13:00:00.000Z'))).toBe('Free trial ends today')
    expect(trialLabel(ends, new Date('2027-01-28T15:00:01.000Z'))).toBe('Free trial ended')
    expect(trialLabel(ends, new Date('2027-03-01T12:00:00.000Z'))).toBe('Free trial ended')
  })

  it('counts right across the change to daylight time', () => {
    expect(trialLabel('2027-03-20T03:30:00.000Z', new Date('2027-03-10T04:30:00.000Z'))).toBe('Free trial · 10 days left')
  })

  it('is nothing without a trial, or for a date it can’t read', () => {
    expect(trialLabel(null, new Date())).toBeNull()
    expect(trialLabel('soon', new Date())).toBeNull()
  })
})

const fullAdmin: AccessUser = { role: 'ADMIN', isFullAdmin: true, permissions: [...PERMISSIONS] }
const office: AccessUser = { role: 'ADMIN', isFullAdmin: false, permissions: ['users', 'school_setup'] }

describe('who sees what', () => {
  const now = new Date('2026-12-29T15:00:00.000Z')
  const trial = { schoolTrialEndsAt: '2027-01-28T15:00:00.000Z' }

  it('the trial line is for full admins only: families and teachers have nothing to do about it', () => {
    expect(trialLineFor({ ...fullAdmin, ...trial }, now)).toBe('Free trial · 30 days left')
    for (const role of ['TEACHER', 'PARENT', 'STUDENT']) expect(trialLineFor({ role, ...trial }, now), role).toBeNull()
    expect(trialLineFor({ ...office, ...trial }, now)).toBeNull()
    expect(trialLineFor(fullAdmin, now)).toBeNull()
  })

  it('the trial line goes once the school has a plan, or the line above the page says more', () => {
    const line = (state: BillingState) => trialLineFor({ ...fullAdmin, ...trial, schoolBilling: { state, daysLeft: null, until: null } }, now)
    expect(line('trial')).toBe('Free trial · 30 days left')
    for (const state of ['active', 'past_due', 'read_only', 'exempt'] as const) expect(line(state), state).toBeNull()
    expect(trialLineFor({ ...fullAdmin, ...trial, schoolBilling: { state: 'grace', daysLeft: 3, until: null } }, new Date('2027-01-30T12:00:00.000Z'))).toBe('Free trial ended')
  })

  it('the trial has all of its last day, whatever time of day it was made', () => {
    const last = { ...fullAdmin, schoolTrialEndsAt: '2027-01-28T15:00:00.000Z', schoolBilling: { state: 'trial' as const, daysLeft: 0, until: '2027-01-29T04:59:59.999Z', lastDay: '2027-01-28' } }
    expect(trialLineFor(last, new Date('2027-01-28T23:00:00.000Z'))).toBe('Free trial ends today')
    expect(trialLineFor(last, new Date('2027-01-28T04:59:00.000Z'))).toBe('Free trial · 1 day left')
    expect(trialLineFor(last, new Date('2027-01-29T05:00:00.000Z'))).toBe('Free trial ended')
  })

  it('a school with an agreed plan never had a trial, whatever its first charge says', () => {
    const agreed = { ...fullAdmin, schoolTrialEndsAt: null, schoolBilling: { state: 'active' as const, daysLeft: null, until: null, ownerSet: true, firstChargeOn: '2027-01-28T14:00:00.000Z' } }
    expect(trialLineFor(agreed, new Date('2027-01-10T15:00:00.000Z'))).toBeNull()
  })

  it('the trial line stays for a plan chosen in the free trial, until the card is charged', () => {
    // The server sends no trial once there is a plan: the first charge is the trial's end.
    const chosen = { ...fullAdmin, schoolTrialEndsAt: null, schoolBilling: { state: 'active' as const, daysLeft: null, until: null, firstChargeOn: '2027-01-28T15:00:00.000Z' } }
    expect(trialLineFor(chosen, now)).toBe('Free trial · 30 days left')
    expect(trialLineFor(chosen, new Date('2027-01-28T13:00:00.000Z'))).toBe('Free trial ends today')
    expect(trialLineFor(chosen, new Date('2027-01-28T15:30:00.000Z'))).toBeNull()
    expect(trialLineFor({ ...chosen, ...office }, now)).toBeNull()
  })

  it('Get started shows for a full admin while the checklist is open', () => {
    expect(getStartedShows({ ...fullAdmin, schoolSetupOpen: true })).toBe(true)
    expect(getStartedShows({ ...fullAdmin, schoolSetupOpen: false })).toBe(false)
    expect(getStartedShows(fullAdmin)).toBe(false)
    expect(getStartedShows({ ...office, schoolSetupOpen: true })).toBe(false)
    expect(getStartedShows({ role: 'PARENT', schoolSetupOpen: true })).toBe(false)
  })
})

describe('words and links', () => {
  it('greets the founder by first name', () => {
    expect(readyTitle('Maple Grove Academy', 'Test Admin')).toBe('Maple Grove Academy is ready, Test.')
    expect(readyTitle('Maple Grove Academy', ' ')).toBe('Maple Grove Academy is ready.')
    expect(readyTitle(null, 'Test Admin')).toBe('Your school is ready, Test.')
  })

  it('the sign-up page’s address', () => {
    expect(signupPath('maplegrove')).toBe('/signup/maplegrove')
  })
})
