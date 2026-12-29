import { describe, expect, it } from 'vitest'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import {
  SCHEDULE_TITLE_MAX, fixedSetup, normalizeBuild, runsLeftOf, scheduleFrom, scheduleTitle, schedulesFrom, sharedFrom,
  stepAfterBuild, workspaceInfo,
  type BuildMessages, type BuildOutcome, type Fix,
} from './flow'

const MESSAGES: BuildMessages = {
  infeasible: 'Nothing fits yet.',
  busy: 'Busy. Try again in a minute.',
  timeout: 'That took too long.',
  limit: 'No free timetables left.',
  error: 'That did not work.',
}

const option = { index: 0, scheduleId: 's1', title: 'Fewest gaps for teachers', meta: '4 gaps', sessions: mapleSessions(), metrics: {} }

describe('normalizeBuild', () => {
  it('passes a good run through, with how many free timetables are left', () => {
    expect(normalizeBuild({ ok: true, run: { id: 'run1', options: [option] }, runsLeft: 2 }, MESSAGES)).toEqual({
      ok: true, run: { id: 'run1', options: [option] }, runsLeft: 2,
    })
  })

  it('keeps the setup the backend built from, when it sends one', () => {
    const out = normalizeBuild({ ok: true, run: { id: 'run1', options: [option] }, runsLeft: 1, setup: mapleSetup() }, MESSAGES)
    expect(out.ok && out.setup?.groups).toHaveLength(2)
  })

  it('keeps the explanation of a run where nothing fits', () => {
    const explanation = {
      causes: [{ text: 'French needs 24 lessons and has 15 periods.', numbers: { needed: 24, available: 15 } }],
      fixes: [{ id: 'f1', title: 'Another teacher takes some French', detail: 'Fits.', patch: [{ op: 'add', path: '/people/-', value: { id: 'p9', name: 'Another teacher' } }] }],
    }
    expect(normalizeBuild({ ok: false, reason: 'infeasible', explanation, runsLeft: 2 }, MESSAGES)).toEqual({
      ok: false, reason: 'infeasible', message: 'Nothing fits yet.', explanation, runsLeft: 2,
    })
  })

  it('keeps the setup the backend tried, when nothing fits after a change in words', () => {
    const out = normalizeBuild({ ok: false, reason: 'infeasible', explanation: { causes: [], fixes: [] }, setup: mapleSetup() }, MESSAGES)
    expect(out.setup?.activities).toHaveLength(2)
    expect(normalizeBuild({ ok: false, reason: 'busy', setup: { nope: true } }, MESSAGES).setup).toBeUndefined()
  })

  it('drops causes and fixes it cannot read', () => {
    const out = normalizeBuild({ ok: false, reason: 'infeasible', explanation: { causes: [{ nope: 1 }, { text: 'Real' }], fixes: [{ id: 'x' }] } }, MESSAGES)
    expect(out.ok === false && out.explanation).toEqual({ causes: [{ text: 'Real' }], fixes: [] })
  })

  it("reads busy, timeout, limit and error, with the backend's message or a plain one", () => {
    expect(normalizeBuild({ ok: false, reason: 'busy', message: 'The builder is busy. Try again in a minute.', runsLeft: 3 }, MESSAGES)).toEqual({
      ok: false, reason: 'busy', message: 'The builder is busy. Try again in a minute.', runsLeft: 3,
    })
    expect(normalizeBuild({ ok: false, reason: 'timeout' }, MESSAGES)).toEqual({ ok: false, reason: 'timeout', message: 'That took too long.' })
    expect(normalizeBuild({ ok: false, reason: 'limit', runsLeft: 0 }, MESSAGES)).toEqual({ ok: false, reason: 'limit', message: 'No free timetables left.', runsLeft: 0 })
    expect(normalizeBuild({ ok: false, reason: 'error', message: '' }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'That did not work.' })
  })

  it('turns a rate limit, an ended session and anything else into an error that never counts', () => {
    expect(normalizeBuild({ rateLimited: true, message: 'Wait 10 minutes.' }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'Wait 10 minutes.', rateLimited: true })
    expect(normalizeBuild({ workspaceExpired: true, message: 'Sign in again.' }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'Sign in again.', expired: true })
    expect(normalizeBuild(null, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'That did not work.' })
    expect(normalizeBuild({ ok: false, reason: 'weird' }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'That did not work.' })
    expect(normalizeBuild({ ok: true, run: { id: 'r', options: [] } }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'That did not work.' })
  })

  it('unwraps { status, data }', () => {
    const out = normalizeBuild({ status: 'success', data: { ok: true, run: { id: 'run1', options: [option] } } }, MESSAGES)
    expect(out.ok).toBe(true)
  })
})

describe('stepAfterBuild', () => {
  const ok: BuildOutcome = { ok: true, run: { id: 'r', options: [option] } }
  const fail = (reason: 'infeasible' | 'busy' | 'timeout' | 'limit' | 'error', extra = {}): BuildOutcome => ({ ok: false, reason, message: 'm', ...extra })

  it('shows the timetable, Nothing fits, or After 3', () => {
    expect(stepAfterBuild(ok, 'public')).toBe('result')
    expect(stepAfterBuild(fail('infeasible'), 'public')).toBe('nothingFits')
    expect(stepAfterBuild(fail('limit'), 'public')).toBe('after')
  })

  it('stays put, with the message and Try again, for busy, timeout and errors', () => {
    expect(stepAfterBuild(fail('busy'), 'public')).toBe('stay')
    expect(stepAfterBuild(fail('timeout'), 'public')).toBe('stay')
    expect(stepAfterBuild(fail('error'), 'public')).toBe('stay')
  })

  it('asks for the email again when the free workspace session ended', () => {
    expect(stepAfterBuild(fail('error', { expired: true }), 'public')).toBe('save')
  })

  it('has no After 3 and no Save inside SchoolMule', () => {
    expect(stepAfterBuild(fail('limit'), 'app')).toBe('stay')
    expect(stepAfterBuild(fail('error', { expired: true }), 'app')).toBe('stay')
    expect(stepAfterBuild(fail('infeasible'), 'app')).toBe('nothingFits')
  })
})

describe('workspaceInfo and runsLeftOf', () => {
  it('reads how many free timetables are left', () => {
    expect(runsLeftOf({ runsLeft: 2 })).toBe(2)
    expect(runsLeftOf({ runsUsed: 1 })).toBe(2)
    expect(runsLeftOf({ runs_used: 3 })).toBe(0)
    expect(runsLeftOf({ runs_used: 5 })).toBe(0)
    expect(runsLeftOf({ workspace: { runsLeft: 1 } })).toBe(1)
    expect(runsLeftOf({})).toBeUndefined()
    expect(runsLeftOf(null)).toBeUndefined()
  })

  it('reads the school name, the setup and the runs, in either spelling', () => {
    expect(workspaceInfo({ workspace: { schoolName: 'Maple Grove Academy', setup: mapleSetup(), runsUsed: 1 } })).toMatchObject({
      schoolName: 'Maple Grove Academy', runsLeft: 2,
    })
    expect(workspaceInfo({ school_name: 'Maple Grove Academy', runs_used: 0, setup: null })).toEqual({
      schoolName: 'Maple Grove Academy', runsLeft: 3, setup: null,
    })
    expect(workspaceInfo({ setup: { not: 'a setup' } })?.setup).toBeNull()
    expect(workspaceInfo('nope')).toBeNull()
  })
})

describe('schedulesFrom and scheduleFrom', () => {
  it('lists saved timetables from an array or a wrapper', () => {
    const rows = [
      { id: 's1', title: 'Option 1: Fewest gaps', created_at: '2026-12-29T10:00:00Z' },
      { id: 's2', title: 'Option 2', runDate: '2026-12-29' },
      { title: 'no id' },
    ]
    expect(schedulesFrom(rows)).toEqual([
      { id: 's1', title: 'Option 1: Fewest gaps', createdAt: '2026-12-29T10:00:00Z' },
      { id: 's2', title: 'Option 2', createdAt: '2026-12-29' },
    ])
    expect(schedulesFrom({ schedules: rows })).toHaveLength(2)
    expect(schedulesFrom({ data: rows })).toHaveLength(2)
    expect(schedulesFrom(undefined)).toEqual([])
  })

  it('reads one saved timetable, with the run it came from', () => {
    expect(scheduleFrom({ schedule: { id: 's1', title: 'Option 1', sessions: mapleSessions(), run_id: 'run1', option_index: 2 } })).toEqual({
      id: 's1', title: 'Option 1', sessions: mapleSessions(), runId: 'run1', optionIndex: 2, setup: null,
    })
    expect(scheduleFrom({ id: 's1', sessions: mapleSessions(), setup: mapleSetup() })).toMatchObject({ title: '', runId: null, optionIndex: 0 })
    expect(scheduleFrom({ id: 's1' })).toBeNull()
  })
})

describe('sharedFrom', () => {
  it('builds a setup to draw a shared timetable from its names and days', () => {
    const shared = sharedFrom({
      title: 'Option 1',
      schoolName: 'Maple Grove Academy',
      setupNames: {
        groups: [{ id: 'g4', name: 'Grade 4' }],
        people: { t1: 'Test Teacher' },
        places: [{ id: 'gym', name: 'Gym' }],
        activities: [{ id: 'math', name: 'Math', groupIds: ['g4'] }],
      },
      days: [{ iso: 1, label: 'Monday', ranges: [{ startMin: 510, endMin: 900 }], breaks: [{ id: 'b', label: 'Recess', startMin: 590, endMin: 605 }] }],
      sessions: mapleSessions(),
    })
    expect(shared?.title).toBe('Option 1')
    expect(shared?.schoolName).toBe('Maple Grove Academy')
    expect(shared?.setup.groups).toEqual([{ id: 'g4', name: 'Grade 4' }])
    expect(shared?.setup.people).toEqual([{ id: 't1', name: 'Test Teacher' }])
    expect(shared?.setup.activities[0]).toMatchObject({ id: 'math', name: 'Math', groupIds: ['g4'], peopleIds: [] })
    expect(shared?.setup.days[0]).toMatchObject({ id: '1', iso: 1, label: 'Monday' })
    expect(shared?.setup.days[0].breaks).toHaveLength(1)
    expect(shared?.sessions).toHaveLength(3)
  })

  it('makes days from the lessons when none are sent', () => {
    const shared = sharedFrom({ title: 'T', sessions: mapleSessions() })
    expect(shared?.setup.days.map((d) => d.iso)).toEqual([1, 2])
    expect(shared?.setup.days[0]).toMatchObject({ label: 'Monday', ranges: [], breaks: [] })
  })

  it('refuses what is not a shared timetable', () => {
    expect(sharedFrom(null)).toBeNull()
    expect(sharedFrom({ title: 'T' })).toBeNull()
  })
})

describe('fixedSetup', () => {
  const addPerson: Fix = { id: 'f1', title: 'Add a teacher', detail: '', patch: [{ op: 'add', path: '/people/-', value: { id: 't3', name: 'New Teacher' } }] }
  const dropFirst: Fix = { id: 'f2', title: 'Drop a class', detail: '', patch: [{ op: 'remove', path: '/groups/0' }] }

  it('applies a fix to the setup it was explained against, never to what is on screen now', () => {
    const base = mapleSetup()
    const once = fixedSetup(base, addPerson)!
    // Pressing it again after a busy build starts from the same base: one teacher added, not two.
    const twice = fixedSetup(base, addPerson)!
    expect(once.people.map((p) => p.id)).toEqual(['t1', 't2', 't3'])
    expect(twice.people.map((p) => p.id)).toEqual(['t1', 't2', 't3'])
    expect(base.people).toHaveLength(2)
  })

  it('a second fix replaces the first instead of stacking on it', () => {
    const base = mapleSetup()
    fixedSetup(base, addPerson)
    const other = fixedSetup(base, dropFirst)!
    expect(other.people).toHaveLength(2)
    expect(other.groups.map((g) => g.id)).toEqual(['g5'])
  })

  it('says null when the patch no longer fits', () => {
    const bad: Fix = { id: 'f3', title: 'Gone', detail: '', patch: [{ op: 'remove', path: '/groups/9' }] }
    expect(fixedSetup(mapleSetup(), bad)).toBeNull()
  })
})

describe('scheduleTitle', () => {
  it('trims a new name and keeps it between 1 and 80 characters', () => {
    expect(SCHEDULE_TITLE_MAX).toBe(80)
    expect(scheduleTitle('  Term 2 draft  ')).toEqual({ ok: true, title: 'Term 2 draft' })
    expect(scheduleTitle('   ')).toEqual({ ok: false, problem: 'empty' })
    expect(scheduleTitle('x'.repeat(80))).toEqual({ ok: true, title: 'x'.repeat(80) })
    expect(scheduleTitle('x'.repeat(81))).toEqual({ ok: false, problem: 'long' })
  })
})
