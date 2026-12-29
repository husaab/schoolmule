import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const handleUnauthorized = vi.fn()
vi.mock('./sessionExpiry', () => ({ handleUnauthorized, handleAccountNotVerified: vi.fn() }))
vi.mock('./clientErrors', () => ({ reportClientEvent: vi.fn() }))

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
})
