import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./sessionExpiry', () => ({ handleUnauthorized: vi.fn(), handleAccountNotVerified: vi.fn() }))
vi.mock('./clientErrors', () => ({ reportClientEvent: vi.fn() }))

const fetchMock = vi.fn()
const reply = (status: number, body: unknown) =>
  fetchMock.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    headers: { get: () => null },
    json: async () => body,
  })

const service = await import('./observeTimetableService')

const last = () => {
  const [url, init] = fetchMock.mock.calls.at(-1)!
  return { url: String(url), init: init as RequestInit, body: init?.body ? JSON.parse(String(init.body)) : undefined }
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('window', {})
  vi.stubGlobal('localStorage', { getItem: () => 'owner-token', setItem: () => {}, removeItem: () => {} })
})
afterEach(() => vi.unstubAllGlobals())

const workspace = {
  id: 'w1', orgName: 'Maple Grove Academy', contactName: 'Test Teacher', role: 'principal', email: 'test@example.test',
  template: 'school', runsUsed: 2, scheduleCount: 3, marketingConsent: true, moveRequestedAt: null, wantMoreAt: null,
  createdAt: '2026-12-01T10:00:00Z', lastActiveAt: '2026-12-02T10:00:00Z',
}

describe('observeTimetableService', () => {
  it('lists the free generator workspaces', async () => {
    reply(200, { workspaces: [workspace] })
    expect(await service.listTimetableWorkspaces()).toEqual([workspace])
    expect(last().url).toMatch(/\/observe\/timetable-workspaces$/)
    expect(last().init.method).toBe('GET')
  })

  it('also reads the list inside the usual { status, data } wrapper', async () => {
    reply(200, { status: 'success', data: { workspaces: [workspace] } })
    expect(await service.listTimetableWorkspaces()).toEqual([workspace])
  })

  it('keeps only the agreed fields, so no setup reaches the page', async () => {
    reply(200, { workspaces: [{ ...workspace, setup: { people: [{ name: 'Someone' }] }, token: 'x' }] })
    const [row] = await service.listTimetableWorkspaces()
    expect(row).toEqual(workspace)
    expect(row).not.toHaveProperty('setup')
  })

  it('imports a workspace into a school and year', async () => {
    reply(200, { ok: true, scheduleIds: ['s1', 's2', 's3'] })
    const out = await service.importTimetableWorkspace('w 1', { school: 'MAPLE', schoolYearId: 'y1' })
    expect(last().url).toMatch(/\/observe\/timetable-workspaces\/w%201\/import$/)
    expect(last().init.method).toBe('POST')
    expect(last().body).toEqual({ school: 'MAPLE', schoolYearId: 'y1' })
    expect(out).toEqual({ ok: true, scheduleIds: ['s1', 's2', 's3'], keptByAccount: [], droppedLessons: 0 })
  })

  it('carries the kept accounts and the lessons that were left out', async () => {
    reply(200, { ok: true, scheduleIds: ['s1'], droppedLessons: 2, keptByAccount: [{ id: 't1', name: 'Sr. Amina', was: 'Amina Test' }] })
    const out = await service.importTimetableWorkspace('w1', { school: 'MAPLE', schoolYearId: 'y1' })
    expect(out.droppedLessons).toBe(2)
    expect(out.keptByAccount).toEqual([{ id: 't1', name: 'Sr. Amina', was: 'Amina Test' }])
  })

  it('reads the extras inside { data } and ignores bad values', async () => {
    reply(200, { status: 'success', data: { ok: true, scheduleIds: [], droppedLessons: 'many', keptByAccount: 'no' } })
    const out = await service.importTimetableWorkspace('w1', { school: 'MAPLE', schoolYearId: 'y1' })
    expect(out).toMatchObject({ droppedLessons: 0, keptByAccount: [] })
  })

  it("keeps the backend's words when a 200 says the import didn't happen", async () => {
    reply(200, { ok: false, message: 'This workspace has nothing to import yet.' })
    const out = await service.importTimetableWorkspace('w1', { school: 'MAPLE', schoolYearId: 'y1' })
    expect(out).toEqual({ ok: false, scheduleIds: [], keptByAccount: [], droppedLessons: 0, message: 'This workspace has nothing to import yet.' })
    reply(200, { status: 'success', data: { ok: false }, message: 'Not this time.' })
    expect(await service.importTimetableWorkspace('w1', { school: 'MAPLE', schoolYearId: 'y1' }))
      .toEqual({ ok: false, scheduleIds: [], keptByAccount: [], droppedLessons: 0, message: 'Not this time.' })
  })

  it("throws the backend's words when an import is refused", async () => {
    reply(409, { ok: false, message: 'That school already has a planner for this year.' })
    await expect(service.importTimetableWorkspace('w1', { school: 'MAPLE', schoolYearId: 'y1' }))
      .rejects.toMatchObject({ status: 409, message: 'That school already has a planner for this year.' })
  })

  it("lists a school's years for the import form", async () => {
    reply(200, { status: 'success', data: [{ schoolYearId: 'y1', label: '2026-2027', isActive: true }] })
    expect(await service.listSchoolYearsFor('MAPLE')).toEqual([{ schoolYearId: 'y1', label: '2026-2027', isActive: true }])
    expect(last().url).toMatch(/\/observe\/schools\/MAPLE\/school-years$/)
  })
})
