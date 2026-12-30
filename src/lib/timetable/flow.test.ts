import { describe, expect, it } from 'vitest'
import { mapleSessions, mapleSetup } from '@/test/timetableFixtures'
import {
  SCHEDULE_TITLE_MAX, closestFor, closestFrom, failureAfterBuild, fixedSetup, normalizeBuild, runToKeep, runsLeftOf, saysNotCounted, scheduleFrom, scheduleTitle,
  schedulesFrom, sharedFrom, stepAfterBuild, workspaceInfo,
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

  it("reads busy, timeout, limit and error, with the backend's message or a plain one, as tries it says didn't count", () => {
    expect(normalizeBuild({ ok: false, reason: 'busy', message: 'The builder is busy. Try again in a minute.', runsLeft: 3 }, MESSAGES)).toEqual({
      ok: false, reason: 'busy', message: 'The builder is busy. Try again in a minute.', runsLeft: 3, notCounted: true,
    })
    expect(normalizeBuild({ ok: false, reason: 'timeout' }, MESSAGES)).toEqual({ ok: false, reason: 'timeout', message: 'That took too long.', notCounted: true })
    expect(normalizeBuild({ ok: false, reason: 'limit', runsLeft: 0 }, MESSAGES)).toEqual({ ok: false, reason: 'limit', message: 'No free timetables left.', runsLeft: 0, notCounted: true })
    expect(normalizeBuild({ ok: false, reason: 'error', message: '' }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'That did not work.', notCounted: true })
  })

  it('turns a rate limit into an error that never counted, and an ended session or anything unreadable into an error that says nothing about it', () => {
    expect(normalizeBuild({ rateLimited: true, message: 'Wait 10 minutes.' }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'Wait 10 minutes.', rateLimited: true, notCounted: true })
    expect(normalizeBuild({ workspaceExpired: true, message: 'Sign in again.' }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'Sign in again.', expired: true })
    expect(normalizeBuild(null, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'That did not work.' })
    expect(normalizeBuild({ ok: false, reason: 'weird' }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'That did not work.' })
    expect(normalizeBuild({ ok: true, run: { id: 'r', options: [] } }, MESSAGES)).toEqual({ ok: false, reason: 'error', message: 'That did not work.' })
  })

  it("says a try didn't count only on the free page, and only when the backend said so", () => {
    const busy = normalizeBuild({ ok: false, reason: 'busy', runsLeft: 2 }, MESSAGES)
    expect(saysNotCounted(busy, 'public')).toBe(true)
    expect(saysNotCounted(busy, 'app')).toBe(false)
    // A thrown error (a 5xx, a 504 from the proxy, a dropped connection): the backend may have counted it.
    expect(saysNotCounted({ ok: false, reason: 'error', message: 'That did not work.' }, 'public')).toBe(false)
    expect(saysNotCounted(normalizeBuild(null, MESSAGES), 'public')).toBe(false)
    expect(saysNotCounted(normalizeBuild({ ok: true, run: { id: 'run1', options: [option] } }, MESSAGES), 'public')).toBe(false)
  })

  it('unwraps { status, data }', () => {
    const out = normalizeBuild({ status: 'success', data: { ok: true, run: { id: 'run1', options: [option] } } }, MESSAGES)
    expect(out.ok).toBe(true)
  })
})

describe('the closest timetable when nothing fits', () => {
  const leftOut = { activityId: 'math', groupId: 'g5', count: 2, text: '2 Math lessons for Grade 5' }
  const closest = () => ({ sessions: mapleSessions(), unplaced: [leftOut], placedCount: 3, unplacedCount: 2, best: true })
  const infeasible = (extra: Record<string, unknown> = {}) => ({
    ok: false, reason: 'infeasible', explanation: { causes: [], fixes: [] }, runsLeft: 2, ...extra,
  })

  it('keeps a closest timetable that reads, proved closest or only the best found', () => {
    const out = normalizeBuild(infeasible({ closest: closest() }), MESSAGES)
    expect(out).toEqual({
      ok: false, reason: 'infeasible', message: 'Nothing fits yet.', explanation: { causes: [], fixes: [] }, runsLeft: 2, closest: closest(),
    })
    expect(closestFrom({ ...closest(), best: false })).toEqual({ ...closest(), best: false })
  })

  it('reads either spelling', () => {
    const snake = {
      sessions: mapleSessions(),
      unplaced: [{ activity_id: 'math', group_id: 'g5', count: 2, text: '2 Math lessons for Grade 5' }],
      placed_count: 3,
      unplaced_count: 2,
      best: true,
    }
    expect(closestFrom(snake)).toEqual(closest())
  })

  it('shows nothing when it is missing or malformed', () => {
    const noBest: Record<string, unknown> = closest()
    delete noBest.best
    const bad: unknown[] = [
      undefined, null, 'closest', [], {}, noBest,
      { ...closest(), sessions: 'all of them' },
      { ...closest(), sessions: [] },
      { ...closest(), sessions: [...mapleSessions(), { courseId: 'math' }] },
      { ...closest(), sessions: [{ ...mapleSessions()[0], day: 'Monday' }] },
      { ...closest(), unplaced: [] },
      { ...closest(), unplaced: 'French' },
      { ...closest(), unplaced: [leftOut, 'French'] },
      { ...closest(), unplaced: [{ ...leftOut, text: undefined }] },
      { ...closest(), unplaced: [{ ...leftOut, text: '   ' }] },
      { ...closest(), unplaced: [{ ...leftOut, count: 0 }] },
      { ...closest(), unplaced: [{ ...leftOut, count: 1.5 }] },
      { ...closest(), unplaced: [{ ...leftOut, activityId: 7 }] },
      { ...closest(), unplaced: [{ ...leftOut, groupId: undefined }] },
      { ...closest(), unplacedCount: 0 },
      { ...closest(), unplacedCount: '2' },
      { ...closest(), placedCount: 0 },
      { ...closest(), placedCount: -1 },
      { ...closest(), best: 'yes' },
    ]
    for (const c of bad) {
      expect(closestFrom(c), JSON.stringify(c)).toBeNull()
      const out = normalizeBuild(infeasible({ closest: c }), MESSAGES)
      expect(out, JSON.stringify(c)).not.toHaveProperty('closest')
      // The rest of Nothing fits still reads.
      expect(out).toMatchObject({ ok: false, reason: 'infeasible', explanation: { causes: [], fixes: [] }, runsLeft: 2 })
    }
  })

  it('is only read on a run where nothing fits', () => {
    expect(normalizeBuild({ ok: false, reason: 'busy', closest: closest() }, MESSAGES)).not.toHaveProperty('closest')
    expect(normalizeBuild({ ok: true, run: { id: 'run1', options: [option] }, closest: closest() }, MESSAGES)).not.toHaveProperty('closest')
  })

  it('is never a run, an option or a saved timetable', () => {
    const sneaky = { ...closest(), scheduleId: 's9', index: 0, title: 'Closest', runId: 'run9' }
    const out = normalizeBuild(infeasible({ closest: sneaky }), MESSAGES)
    expect(out.ok).toBe(false)
    expect(out).not.toHaveProperty('run')
    // Only the contract's fields come through: nothing to save it, share it or count it by.
    expect(out.ok === false && out.closest).toEqual(closest())
    expect(stepAfterBuild(out, 'public')).toBe('nothingFits')
  })

  it('shows on the free page only, never inside SchoolMule', () => {
    const out = normalizeBuild(infeasible({ closest: closest() }), MESSAGES)
    expect(closestFor(out, 'public')).toEqual(closest())
    expect(closestFor(out, 'app')).toBeNull()
    expect(closestFor(normalizeBuild(infeasible(), MESSAGES), 'public')).toBeNull()
    expect(closestFor({ ok: true, run: { id: 'r', options: [option] } }, 'public')).toBeNull()
  })
})

describe('failureAfterBuild and runToKeep: what a build leaves behind', () => {
  const leftOut = { activityId: 'math', groupId: 'g5', count: 2, text: '2 Math lessons for Grade 5' }
  const withClosest = normalizeBuild({
    ok: false, reason: 'infeasible', explanation: { causes: [{ text: 'Math needs more periods.' }], fixes: [] },
    closest: { sessions: mapleSessions(), unplaced: [leftOut], placedCount: 3, unplacedCount: 2, best: true },
  }, MESSAGES)
  const without = normalizeBuild({ ok: false, reason: 'infeasible', explanation: { causes: [{ text: 'Still too much Math.' }], fixes: [] } }, MESSAGES)
  const ok = normalizeBuild({ ok: true, run: { id: 'run1', options: [option] } }, MESSAGES)
  const busy = normalizeBuild({ ok: false, reason: 'busy' }, MESSAGES)
  const ctx = (mode: 'public' | 'app' = 'public') => ({ mode, undoable: false, base: mapleSetup() })

  it('a Nothing fits keeps its closest week on the free page, and none inside SchoolMule', () => {
    const failure = failureAfterBuild(null, withClosest, ctx())
    expect(failure).toMatchObject({ message: 'Nothing fits yet.', undoable: false, seq: 1 })
    expect(failure?.closest?.unplaced).toEqual([leftOut])
    expect(failureAfterBuild(null, withClosest, ctx('app'))?.closest).toBeNull()
  })

  it('a later Nothing fits without one clears it, and counts up so the page starts fresh', () => {
    const first = failureAfterBuild(null, withClosest, ctx())
    const second = failureAfterBuild(first, without, { ...ctx(), instruction: 'No Math on Monday', undoable: true })
    expect(second).toMatchObject({ closest: null, seq: 2, instruction: 'No Math on Monday', undoable: true })
    expect(second?.explanation?.causes).toEqual([{ text: 'Still too much Math.' }])
    expect(failureAfterBuild(second, withClosest, ctx())?.seq).toBe(3)
  })

  it('a timetable that worked clears it; busy, a timeout or an error leave it as it was', () => {
    const first = failureAfterBuild(null, withClosest, ctx())
    expect(failureAfterBuild(first, ok, ctx())).toBeNull()
    expect(failureAfterBuild(first, busy, ctx())).toBe(first)
    expect(failureAfterBuild(null, busy, ctx())).toBeNull()
  })

  it('only a timetable that worked is kept as a run; the closest week never is', () => {
    expect(runToKeep(ok)).toEqual({ id: 'run1', options: [option] })
    expect(runToKeep(withClosest)).toBeNull()
    expect(runToKeep(busy)).toBeNull()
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
