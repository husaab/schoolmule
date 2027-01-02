import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const handleUnauthorized = vi.fn()
vi.mock('./sessionExpiry', () => ({ handleUnauthorized, handleAccountNotVerified: vi.fn() }))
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

const service = await import('./timetableService')
import { mapleSetup } from '@/test/timetableFixtures'
import { READ_ONLY_MESSAGE } from '@/lib/readOnly'

const last = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)!
  return { url: String(url), init: init as RequestInit & { headers: Record<string, string> } }
}

beforeEach(() => {
  memory.clear()
  handleUnauthorized.mockReset()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('window', {})
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('timetableService', () => {
  it('sends the workspace token from localStorage on workspace calls', async () => {
    memory.set('sm.timetable.token', 'tok-1')
    reply(200, { workspace: {} })
    await service.getWorkspace()
    expect(last().url).toMatch(/\/timetable\/workspace$/)
    expect(last().init.method).toBe('GET')
    expect(last().init.headers['X-Workspace-Token']).toBe('tok-1')
  })

  it('sends no token header when there is none, or no window', async () => {
    reply(200, [])
    await service.templates()
    expect(last().url).toMatch(/\/timetable\/templates$/)
    expect(last().init.headers['X-Workspace-Token']).toBeUndefined()

    vi.stubGlobal('window', undefined)
    memory.set('sm.timetable.token', 'tok-1')
    expect(service.getToken()).toBeNull()
  })

  it('verifies a code and keeps the token', async () => {
    reply(200, { token: 'new-token', workspace: { id: 'w' } })
    await service.verify({
      email: 'a@example.test', code: '123456', schoolName: 'Maple Grove Academy', personName: 'Test Teacher',
      role: 'teacher', marketingConsent: false, template: 'school',
    })
    expect(last().url).toMatch(/\/timetable\/auth\/verify$/)
    expect(last().init.method).toBe('POST')
    expect(memory.get('sm.timetable.token')).toBe('new-token')
  })

  it('builds the public paths', async () => {
    const calls: [() => Promise<unknown>, string, string][] = [
      [() => service.requestCode('a@example.test'), 'POST', '/timetable/auth/request-code'],
      [() => service.saveSetup(mapleSetup()), 'PUT', '/timetable/workspace/setup'],
      [() => service.build({ pins: [] }), 'POST', '/timetable/workspace/build'],
      [() => service.checkSwap({ runId: 'r', optionIndex: 0, sessions: [], a: 'x:0', b: 'y:0' }), 'POST', '/timetable/workspace/check-swap'],
      [() => service.listSchedules(), 'GET', '/timetable/workspace/schedules'],
      [() => service.getSchedule('s 1'), 'GET', '/timetable/workspace/schedules/s%201'],
      [() => service.saveSchedule('s1', []), 'PUT', '/timetable/workspace/schedules/s1'],
      [() => service.share('s1'), 'POST', '/timetable/workspace/schedules/s1/share'],
      [() => service.getShared('abc'), 'GET', '/timetable/share/abc'],
      [() => service.moveRequest(), 'POST', '/timetable/workspace/move-request'],
      [() => service.wantMore(), 'POST', '/timetable/workspace/want-more'],
      [() => service.revise(mapleSetup(), 'No PE on Monday'), 'POST', '/timetable/revise'],
      [() => service.check(mapleSetup()), 'POST', '/timetable/check'],
    ]
    for (const [call, method, path] of calls) {
      reply(200, {})
      await call()
      expect(last().init.method, path).toBe(method)
      expect(last().url.endsWith(path), path).toBe(true)
    }
  })

  it('renames a timetable with PATCH {title} and deletes one with DELETE, with the workspace token', async () => {
    memory.set('sm.timetable.token', 'tok-1')
    reply(200, { ok: true, schedule: { id: 's 1', title: 'Term 2 draft' } })
    const renamed = await service.renameSchedule('s 1', 'Term 2 draft')
    expect(last().url.endsWith('/timetable/workspace/schedules/s%201')).toBe(true)
    expect(last().init.method).toBe('PATCH')
    expect(JSON.parse(String(last().init.body))).toEqual({ title: 'Term 2 draft' })
    expect(last().init.headers['X-Workspace-Token']).toBe('tok-1')
    expect(renamed).toEqual({ ok: true, schedule: { id: 's 1', title: 'Term 2 draft' } })

    reply(200, { ok: true })
    await service.deleteSchedule('s1')
    expect(last().url.endsWith('/timetable/workspace/schedules/s1')).toBe(true)
    expect(last().init.method).toBe('DELETE')
    expect(last().init.headers['X-Workspace-Token']).toBe('tok-1')
    // Deleting one timetable keeps the workspace.
    expect(memory.get('sm.timetable.token')).toBe('tok-1')
  })

  it('turns a share link off with DELETE on its share route, with the workspace token', async () => {
    memory.set('sm.timetable.token', 'tok-1')
    reply(200, { ok: true })
    const out = await service.unshare('s 1')
    expect(last().url.endsWith('/timetable/workspace/schedules/s%201/share')).toBe(true)
    expect(last().init.method).toBe('DELETE')
    expect(last().init.headers['X-Workspace-Token']).toBe('tok-1')
    expect(last().init.headers['Content-Type']).toBeUndefined()
    expect(out).toEqual({ ok: true })
    // The workspace stays signed in.
    expect(memory.get('sm.timetable.token')).toBe('tok-1')
  })

  it('turning a link off: a 401 clears the token, a 429 reads its message', async () => {
    memory.set('sm.timetable.token', 'old')
    reply(401, { message: 'Sign in again.' })
    const expired = await service.unshare('s1')
    expect(service.isWorkspaceExpired(expired)).toBe(true)
    expect(memory.has('sm.timetable.token')).toBe(false)
    expect(handleUnauthorized).not.toHaveBeenCalled()

    memory.set('sm.timetable.token', 'tok-1')
    reply(429, { error: 'RATE_LIMITED', message: 'Too many tries. Wait a minute.', retryAfterSeconds: 60 })
    expect(await service.unshare('s1')).toEqual({ rateLimited: true, message: 'Too many tries. Wait a minute.' })

    reply(404, { ok: false, message: 'That timetable is gone.' })
    await expect(service.unshare('s1')).rejects.toMatchObject({ status: 404, message: 'That timetable is gone.' })
  })

  it('a timetable that is gone is a normal error with the backend words', async () => {
    memory.set('sm.timetable.token', 'tok-1')
    reply(404, { ok: false, message: 'That timetable is gone.' })
    await expect(service.deleteSchedule('s1')).rejects.toMatchObject({ status: 404, message: 'That timetable is gone.' })
    reply(404, { ok: false, message: 'That timetable is gone.' })
    await expect(service.renameSchedule('s1', 'New')).rejects.toMatchObject({ status: 404 })
  })

  it('signs in with only the email and code', async () => {
    reply(200, { token: 'again', workspace: { id: 'w' } })
    await service.verify({ email: 'a@example.test', code: '123456' })
    expect(JSON.parse(String(last().init.body))).toEqual({ email: 'a@example.test', code: '123456' })
    expect(memory.get('sm.timetable.token')).toBe('again')
  })

  it('deletes the workspace and forgets the token', async () => {
    memory.set('sm.timetable.token', 'tok-1')
    reply(200, { ok: true })
    await service.deleteWorkspace()
    expect(last().init.method).toBe('DELETE')
    expect(memory.has('sm.timetable.token')).toBe(false)
  })

  it('reads with a multipart upload: text, template, setup as JSON and files[]', async () => {
    reply(200, { summary: 's' })
    const file = new Blob(['x'], { type: 'text/plain' })
    await service.read({ text: 'Math twice a week', template: 'school', setup: mapleSetup(), files: [file] })
    const { url, init } = last()
    expect(url).toMatch(/\/timetable\/read$/)
    expect(init.method).toBe('POST')
    const form = init.body as FormData
    expect(form.get('text')).toBe('Math twice a week')
    expect(form.get('template')).toBe('school')
    expect(JSON.parse(String(form.get('setup'))).version).toBe(1)
    expect(form.getAll('files')).toHaveLength(1)
  })

  it('never sends the SchoolMule session on public calls, even when one exists', async () => {
    memory.set('auth_token', 'session-jwt')
    memory.set('sm.timetable.token', 'tok-1')
    const calls = [
      () => service.templates(), () => service.getWorkspace(), () => service.check(mapleSetup()),
      () => service.read({ text: 't', template: 'school' }), () => service.requestCode('a@example.test'),
      () => service.getShared('abc'),
    ]
    for (const call of calls) {
      reply(200, {})
      await call()
      const h = last().init.headers ?? {}
      expect(Object.keys(h).map((k) => k.toLowerCase())).not.toContain('authorization')
      expect(Object.keys(h).map((k) => k.toLowerCase())).not.toContain('x-school-year')
    }
  })

  it('on a public 401, keeps the person signed in, clears the workspace token and says it expired', async () => {
    memory.set('auth_token', 'session-jwt')
    memory.set('sm.timetable.token', 'old')
    reply(401, { message: 'Sign in again.' })
    const out = await service.getWorkspace()
    expect(service.isWorkspaceExpired(out)).toBe(true)
    expect(memory.has('sm.timetable.token')).toBe(false)
    expect(memory.get('auth_token')).toBe('session-jwt')
    expect(handleUnauthorized).not.toHaveBeenCalled()
  })

  it('a refused code is a normal error, with or without a stale workspace token', async () => {
    reply(401, { message: 'That code is wrong.' })
    await expect(service.requestCode('a@example.test')).rejects.toMatchObject({ status: 401 })

    memory.set('sm.timetable.token', 'stale')
    reply(401, { message: 'That code is wrong.' })
    await expect(
      service.verify({
        email: 'a@example.test', code: '000000', schoolName: 'Maple Grove Academy', personName: 'Test Teacher',
        role: 'teacher', marketingConsent: false, template: 'school',
      }),
    ).rejects.toMatchObject({ status: 401, message: 'That code is wrong.' })
    expect(memory.get('sm.timetable.token')).toBe('stale')
    expect(handleUnauthorized).not.toHaveBeenCalled()
  })

  it('builds export urls, public and shared', () => {
    expect(service.exportUrl('s1', { format: 'xlsx', view: 'teacher' })).toMatch(
      /\/timetable\/workspace\/schedules\/s1\/export\?format=xlsx&view=teacher$/,
    )
    expect(service.exportUrl('s1', { format: 'pdf', view: 'class', shareToken: 'abc' })).toMatch(
      /\/timetable\/share\/abc\/export\?format=pdf&view=class$/,
    )
  })

  it('turns a 429 into rateLimited and keeps other errors thrown', async () => {
    reply(429, { error: 'RATE_LIMITED', message: 'Too many tries. Wait a minute.', retryAfterSeconds: 60 })
    const out = await service.build({})
    expect(out).toEqual({ rateLimited: true, message: 'Too many tries. Wait a minute.' })
    expect(service.isRateLimited(out)).toBe(true)

    reply(500, { message: 'Something broke' })
    await expect(service.build({})).rejects.toMatchObject({ status: 500 })
  })

  it('calls the in-app twins on /schedule-planner', async () => {
    const calls: [() => Promise<unknown>, string, string][] = [
      [() => service.appRead({ text: 't', template: 'school' }), 'POST', '/schedule-planner/read'],
      [() => service.appRevise(mapleSetup(), 'x'), 'POST', '/schedule-planner/revise'],
      [() => service.appSetup(), 'GET', '/schedule-planner/setup'],
      [() => service.applySetup(mapleSetup()), 'POST', '/schedule-planner/apply-setup'],
      [() => service.appCheckSwap({ sessions: [], a: 'x:0', b: 'y:0' }), 'POST', '/schedule-planner/check-swap'],
    ]
    for (const [call, method, path] of calls) {
      reply(200, {})
      await call()
      expect(last().init.method, path).toBe(method)
      expect(last().url.endsWith(path), path).toBe(true)
      expect(last().init.headers['X-Workspace-Token']).toBeUndefined()
    }
  })

  it('turns a 429 from the in-app reader and swap limits into rateLimited, with its plain words', async () => {
    const limited = { error: 'RATE_LIMITED', message: 'You have read a lot of timetables today. Try again tomorrow.' }
    const calls: (() => Promise<unknown>)[] = [
      () => service.appRead({ text: 't', template: 'school' }),
      () => service.appRevise(mapleSetup(), 'No PE on Monday'),
      () => service.appCheckSwap({ sessions: [], a: 'x:0', b: 'y:0' }),
    ]
    for (const call of calls) {
      reply(429, limited)
      expect(await call()).toEqual({ rateLimited: true, message: limited.message })
    }
    // Anything else is still thrown, for the screen to word.
    reply(400, { message: 'Paste up to 8,000 characters.' })
    await expect(service.appRead({ text: 't', template: 'school' })).rejects.toMatchObject({ status: 400 })
  })

  it("keeps the AI limit's code with its sentence, so a paused school's refusal can be a plain notice", async () => {
    const off = { success: false, status: 'failed', code: 'AI_LIMIT_SCHOOL_PAUSED', message: "AI features aren't available at your school right now." }
    reply(429, off)
    expect(await service.appRead({ text: 't', template: 'school' })).toEqual({ rateLimited: true, code: off.code, message: off.message })
    reply(429, off)
    expect(await service.appRevise(mapleSetup(), 'No PE on Monday')).toEqual({ rateLimited: true, code: off.code, message: off.message })
  })

  it("a read-only school's refusal is thrown with main's one sentence and its code, and said once", async () => {
    handleSchoolReadOnly.mockReset()
    const refusal = { success: false, status: 'failed', code: 'SCHOOL_READ_ONLY', message: 'Words for an administrator.' }
    const calls: (() => Promise<unknown>)[] = [
      () => service.applySetup(mapleSetup()),
      () => service.appCheckSwap({ sessions: [], a: 'x:0', b: 'y:0' }),
      () => service.appRead({ text: 't', template: 'school' }),
    ]
    for (const call of calls) {
      reply(402, refusal)
      await expect(call()).rejects.toMatchObject({ status: 402, code: 'SCHOOL_READ_ONLY', message: READ_ONLY_MESSAGE })
    }
    expect(handleSchoolReadOnly).toHaveBeenCalledTimes(calls.length)
  })

  describe('applySetup answer', () => {
    it('reads the counts and the kept accounts', async () => {
      reply(200, { created: 2, updated: 1, removed: 0, keptByAccount: [{ id: 't1', name: 'Sr. Amina', was: 'Amina Test' }] })
      expect(await service.applySetup(mapleSetup())).toEqual({
        created: 2, updated: 1, removed: 0, keptByAccount: [{ id: 't1', name: 'Sr. Amina', was: 'Amina Test' }],
      })
    })

    it('reads an answer inside { data }', async () => {
      reply(200, { status: 'success', data: { created: 1, updated: 0, removed: 0, keptByAccount: [{ id: 't1', name: 'Mr. Omar', was: 'Omar Test' }] } })
      expect((await service.applySetup(mapleSetup())).keptByAccount).toHaveLength(1)
    })

    it('copes with an older answer that has no keptByAccount', async () => {
      reply(200, { created: 3, updated: 0, removed: 1 })
      expect(await service.applySetup(mapleSetup())).toEqual({ created: 3, updated: 0, removed: 1, keptByAccount: [] })
      reply(200, {})
      expect(await service.applySetup(mapleSetup())).toEqual({ created: 0, updated: 0, removed: 0, keptByAccount: [] })
    })
  })
})
