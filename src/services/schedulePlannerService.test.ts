import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./sessionExpiry', () => ({ handleUnauthorized: vi.fn(), handleAccountNotVerified: vi.fn() }))
vi.mock('./clientErrors', () => ({ reportClientEvent: vi.fn() }))
const handleSchoolReadOnly = vi.fn()
vi.mock('./schoolReadOnly', () => ({ handleSchoolReadOnly, handleSavedWhileReadOnly: vi.fn() }))

const memory = new Map<string, string>()
const fetchMock = vi.fn()

const reply = (status: number, body: unknown) =>
  fetchMock.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    headers: { get: () => null },
    json: async () => body,
  })

const notJson = (status: number) =>
  fetchMock.mockResolvedValueOnce({
    ok: false,
    status,
    statusText: 'Bad Gateway',
    headers: { get: () => 'text/html' },
    json: async () => {
      throw new SyntaxError('Unexpected token <')
    },
  })

const service = await import('./schedulePlannerService')
const { useSchoolYearStore } = await import('@/store/useSchoolYearStore')

const last = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)!
  return {
    url: String(url),
    init: init as RequestInit & { headers: Record<string, string> },
    body: init?.body ? JSON.parse(String(init.body)) : undefined,
  }
}

const rule = {
  ruleId: 'r1',
  kind: 'availability',
  strength: 'must',
  weight: null,
  target: { teacherIds: ['t1'] },
  params: { mode: 'never', windows: [{ day: 3, startMin: 480, endMin: 900 }] },
  source: { quote: '' },
  text: 'Test Teacher: not available on Wednesday',
}

beforeEach(() => {
  memory.clear()
  memory.set('auth_token', 'staff-token')
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('window', {})
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
  })
  useSchoolYearStore.setState({ selectedYearId: 'year-1' })
})
afterEach(() => vi.unstubAllGlobals())

describe('planner rules', () => {
  it('lists the rules with the school login and the year on screen', async () => {
    reply(200, { status: 'success', data: [rule] })
    const res = await service.listPlannerRules()
    expect(last().url).toMatch(/\/schedule-planner\/rules$/)
    expect(last().init.method).toBe('GET')
    expect(last().init.headers.Authorization).toBe('Bearer staff-token')
    expect(last().init.headers['X-School-Year']).toBe('year-1')
    expect(res.data).toEqual([rule])
  })

  it('creates a rule with POST and sends only the rule body', async () => {
    reply(201, { status: 'success', data: rule })
    const input = {
      kind: 'availability' as const,
      strength: 'must' as const,
      target: { teacherIds: ['t1'] },
      params: { mode: 'never', windows: [{ day: 3, startMin: 480, endMin: 900 }] },
      text: 'Test Teacher: not available on Wednesday',
    }
    const res = await service.createPlannerRule(input)
    expect(last().url).toMatch(/\/schedule-planner\/rules$/)
    expect(last().init.method).toBe('POST')
    expect(last().body).toEqual(input)
    expect(res.data.ruleId).toBe('r1')
  })

  it('edits a rule with PATCH /rules/:ruleId, escaping the id', async () => {
    reply(200, { status: 'success', data: { ...rule, strength: 'prefer', weight: 10 } })
    await service.updatePlannerRule('r 1', { kind: 'availability', strength: 'prefer', weight: 10, target: { teacherIds: ['t1'] }, params: {} })
    expect(last().url).toMatch(/\/schedule-planner\/rules\/r%201$/)
    expect(last().init.method).toBe('PATCH')
    expect(last().body).toMatchObject({ strength: 'prefer', weight: 10 })
  })

  it('deletes a rule with DELETE /rules/:ruleId', async () => {
    reply(200, { status: 'success', data: { ruleId: 'r1' } })
    await service.deletePlannerRule('r1')
    expect(last().url).toMatch(/\/schedule-planner\/rules\/r1$/)
    expect(last().init.method).toBe('DELETE')
  })

  it("throws the backend's plain words on a 400 and a 404", async () => {
    reply(400, { status: 'failed', message: 'This rule needs at least one time.' })
    await expect(service.createPlannerRule({ kind: 'window', strength: 'must', target: {}, params: {} }))
      .rejects.toMatchObject({ status: 400, message: 'This rule needs at least one time.' })
    reply(404, { status: 'failed', message: 'Rule not found' })
    await expect(service.deletePlannerRule('gone')).rejects.toMatchObject({ status: 404, message: 'Rule not found' })
  })
})

describe('combined and split courses', () => {
  it('sends classGroupIds and parallelGroup on the existing course routes', async () => {
    reply(201, { status: 'success', data: {} })
    await service.createCourse('g7', {
      name: 'Gym', sessionsPerWeek: 2, maxPerDay: 1, candidateTeacherIds: [],
      classGroupIds: ['g7', 'g8'], parallelGroup: null,
    })
    expect(last().url).toMatch(/\/schedule-planner\/class-groups\/g7\/courses$/)
    expect(last().body).toMatchObject({ classGroupIds: ['g7', 'g8'], parallelGroup: null })

    reply(200, { status: 'success', data: {} })
    await service.updateCourse('c1', { parallelGroup: 'Grade 7 options', classGroupIds: ['g7'] })
    expect(last().url).toMatch(/\/schedule-planner\/courses\/c1$/)
    expect(last().init.method).toBe('PATCH')
    expect(last().body).toEqual({ parallelGroup: 'Grade 7 options', classGroupIds: ['g7'] })
  })
})

describe('generateSchedules', () => {
  const candidate = {
    candidateIndex: 0,
    title: 'Fewest gaps',
    sessions: [],
    metrics: {
      teacherLoadStdDev: 1, avgGapMinutesPerClass: 0,
      preferences: { kept: 8, total: 9, missed: [{ ruleId: 'r2', text: 'Math not after lunch', count: 1 }] },
    },
  }

  it('keeps option titles and the preferences kept', async () => {
    reply(200, { status: 'success', data: { candidates: [candidate], meta: { requested: 3, returned: 1, elapsedMs: 900, timedOut: false, seed: 1, warnings: [] } } })
    const out = await service.generateSchedules({ numCandidates: 3 })
    expect(last().url).toMatch(/\/schedule-planner\/generate$/)
    expect(last().init.headers['X-School-Year']).toBe('year-1')
    expect(out.ok).toBe(true)
    if (!out.ok) return
    expect(out.result.candidates[0].title).toBe('Fewest gaps')
    expect(out.result.candidates[0].metrics?.preferences).toEqual(candidate.metrics.preferences)
  })

  it('reads a timetable that came back as options', async () => {
    reply(200, { status: 'success', data: { options: [candidate], meta: { requested: 3, returned: 1, elapsedMs: 900, timedOut: false, seed: 1, warnings: [] } } })
    const out = await service.generateSchedules({})
    expect(out.ok && out.result.candidates[0].title).toBe('Fewest gaps')
  })

  it('says the scheduler is busy in its own words (503) and offers another try', async () => {
    reply(503, { status: 'failed', message: 'The scheduler is busy right now. Try again in a minute.' })
    const out = await service.generateSchedules({})
    expect(out).toMatchObject({ ok: false, kind: 'busy', status: 503, message: 'The scheduler is busy right now. Try again in a minute.' })
  })

  it('names the new scheduler when it is needed and switched off (422 NEEDS_CPSAT)', async () => {
    reply(422, { status: 'failed', code: 'NEEDS_CPSAT', message: 'needs cp-sat' })
    expect(await service.generateSchedules({})).toMatchObject({
      ok: false, kind: 'needsCpsat', message: "This timetable needs the new scheduler. It isn't switched on yet.",
    })
    reply(422, { status: 'failed', message: 'x', data: { phase: 'preSolve', diagnostics: [{ code: 'NEEDS_CPSAT', message: 'x' }], partial: null } })
    expect(await service.generateSchedules({})).toMatchObject({ kind: 'needsCpsat' })
  })

  it('never shows the raw error when the answers failed the check (422 internal)', async () => {
    reply(422, {
      status: 'failed',
      message: 'CP-SAT candidates failed the validator and were dropped',
      data: { phase: 'internal', diagnostics: [{ code: 'SOLVER_ORACLE_MISMATCH', message: 'raw' }], partial: null },
    })
    expect(await service.generateSchedules({})).toMatchObject({
      ok: false, kind: 'internal', message: 'Something went wrong building this timetable. Try again, or change a rule.',
    })
  })

  it("shows the limit's own message on a 429", async () => {
    reply(429, { error: 'RATE_LIMITED', message: 'Too many timetables at once. Try again in 2 minutes.', retryAfterSeconds: 120 })
    expect(await service.generateSchedules({})).toMatchObject({
      ok: false, kind: 'rateLimited', status: 429, message: 'Too many timetables at once. Try again in 2 minutes.',
    })
  })

  it('carries the explanation when nothing fits', async () => {
    const explanation = {
      causes: [{ text: 'Grade 4 needs 32 lessons but has 30 periods.', numbers: { needed: 32, available: 30 } }],
      fixes: [{ id: 'f1', title: 'Drop one Gym', detail: 'Gym 2 a week becomes 1.', patch: [{ op: 'replace', path: '/activities/0/perWeek', value: 1 }] }],
    }
    reply(422, { status: 'failed', message: 'No valid schedule exists', data: { phase: 'search', diagnostics: [], partial: null, explanation } })
    const out = await service.generateSchedules({})
    expect(out).toMatchObject({ ok: false, kind: 'infeasible', explanation })
    if (!out.ok) expect(out.failure?.phase).toBe('search')
  })

  it('keeps the setup the explanation was worked out against, so a fix can be moved onto today\'s', async () => {
    const base = { version: 1, template: 'school', defaultMinutes: 40, days: [], groups: [], people: [{ id: 't1', name: 'Test Teacher' }], places: [], activities: [], rules: [] }
    const explanation = { causes: [], fixes: [], base }
    reply(422, { status: 'failed', message: 'No valid schedule exists', data: { phase: 'search', diagnostics: [], partial: null, explanation } })
    const out = await service.generateSchedules({})
    expect(!out.ok && out.explanation?.base).toEqual(base)
  })

  it('keeps the diagnostics of an older infeasible answer', async () => {
    reply(422, { status: 'failed', message: 'Teacher overbooked', data: { phase: 'preSolve', diagnostics: [{ code: 'TEACHER_OVERBOOKED', message: 'Teacher overbooked' }], partial: null } })
    const out = await service.generateSchedules({})
    expect(out).toMatchObject({ ok: false, kind: 'infeasible', message: 'Teacher overbooked' })
    if (!out.ok) expect(out.failure?.diagnostics).toHaveLength(1)
  })

  it('turns a page that is not JSON into plain words', async () => {
    notJson(502)
    expect(await service.generateSchedules({})).toMatchObject({ ok: false, kind: 'error', message: "The timetable couldn't be made. Check your connection and try again." })
  })

  it("a read-only school's generate is a plain notice in main's one sentence, and the school is told once", async () => {
    handleSchoolReadOnly.mockReset()
    const body = { success: false, status: 'failed', code: 'SCHOOL_READ_ONLY', message: 'Words for an administrator.' }
    fetchMock.mockResolvedValueOnce({
      ok: false, status: 402, statusText: '', headers: { get: () => null },
      json: async () => body,
      clone: () => ({ json: async () => body }),
    })
    const { READ_ONLY_MESSAGE } = await import('@/lib/readOnly')
    expect(await service.generateSchedules({})).toMatchObject({ ok: false, kind: 'readOnly', status: 402, message: READ_ONLY_MESSAGE, failure: null })
    expect(handleSchoolReadOnly).toHaveBeenCalledTimes(1)
    expect(service.readGenerateFailure(402, body)).toMatchObject({ kind: 'readOnly', message: READ_ONLY_MESSAGE })
  })

  it("keeps a 400's plain message (the setup is missing something)", async () => {
    reply(400, { status: 'failed', message: 'Add at least one teacher before generating' })
    expect(await service.generateSchedules({})).toMatchObject({ ok: false, kind: 'error', message: 'Add at least one teacher before generating', failure: null })
  })
})
