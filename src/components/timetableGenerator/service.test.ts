import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiClient'
import { READ_ONLY_MESSAGE } from '@/lib/readOnly'
import { ERRORS } from './copy'

const tt = vi.hoisted(() => ({
  read: vi.fn(), revise: vi.fn(), check: vi.fn(), appRead: vi.fn(), appRevise: vi.fn(),
}))
vi.mock('@/services/timetableService', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/services/timetableService')>()
  return { ...real, ...tt }
})

import { errorMessage, serviceFor, toOutcome } from './service'
import { mapleSetup } from '@/test/timetableFixtures'

beforeEach(() => {
  for (const fn of Object.values(tt)) fn.mockReset()
})

describe('toOutcome', () => {
  it('passes a result through', async () => {
    expect(await toOutcome(async () => ({ summary: 'ok' }))).toEqual({ ok: true, value: { summary: 'ok' } })
  })

  it("unwraps the planner's { status, data } envelope", async () => {
    expect(await toOutcome(async () => ({ status: 'success', data: { summary: 'ok' } }))).toEqual({ ok: true, value: { summary: 'ok' } })
  })

  it('turns a rate limit into its message, never a throw', async () => {
    expect(await toOutcome(async () => ({ rateLimited: true, message: 'Try again in 10 minutes.' })))
      .toEqual({ ok: false, rateLimited: true, message: 'Try again in 10 minutes.' })
  })

  it('turns an ended session into its message, marked expired so the page can ask to sign in', async () => {
    expect(await toOutcome(async () => ({ workspaceExpired: true, message: 'Sign in again.' })))
      .toEqual({ ok: false, expired: true, message: 'Sign in again.' })
  })

  it("shows the server's plain refusal, and hides server faults and network errors", async () => {
    const tooLong = new ApiError('Paste up to 8,000 characters', { status: 413 })
    expect(await toOutcome(async () => { throw tooLong })).toEqual({ ok: false, message: 'Paste up to 8,000 characters' })
    const crash = new ApiError('Internal Server Error', { status: 500 })
    expect(await toOutcome(async () => { throw crash })).toEqual({ ok: false, message: ERRORS.generic })
    expect(await toOutcome(async () => { throw new TypeError('Failed to fetch') })).toEqual({ ok: false, message: ERRORS.generic })
  })

  it("a read-only school's refusal says so in main's one sentence, and is a plain notice", async () => {
    // apiClient and apiUpload already put READ_ONLY_MESSAGE in place of the server's words for administrators.
    const readOnly = new ApiError(READ_ONLY_MESSAGE, { status: 402, code: 'SCHOOL_READ_ONLY' })
    expect(errorMessage(readOnly)).toBe(READ_ONLY_MESSAGE)
    expect(await toOutcome(async () => { throw readOnly })).toEqual({ ok: false, paused: true, message: READ_ONLY_MESSAGE })
  })

  it("an AI refusal says the server's reason: a paused school's is a plain notice, a limit is not", async () => {
    const off = "AI features aren't available at your school right now."
    expect(await toOutcome(async () => ({ rateLimited: true, code: 'AI_LIMIT_SCHOOL_PAUSED', message: off })))
      .toEqual({ ok: false, rateLimited: true, paused: true, message: off })
    const today = "You've reached today's limit for AI features. It resets tomorrow."
    expect(await toOutcome(async () => ({ rateLimited: true, code: 'AI_LIMIT_USER_DAILY', message: today })))
      .toEqual({ ok: false, rateLimited: true, message: today })
    // A limit that came some other way than a 429 still says the server's words.
    expect(errorMessage(new ApiError(off, { status: 403, code: 'AI_LIMIT_SCHOOL_PAUSED' }))).toBe(off)
  })

  it('writes a message for anything', () => {
    expect(errorMessage(new ApiError('Up to 3 files', { status: 400 }))).toBe('Up to 3 files')
    expect(errorMessage(new ApiError('', { status: 400 }))).toBe(ERRORS.generic)
    expect(errorMessage('nope')).toBe(ERRORS.generic)
  })
})

describe('serviceFor', () => {
  it('uses the public calls on the free page', async () => {
    tt.read.mockResolvedValue({ summary: 'public' })
    tt.check.mockResolvedValue({ fits: true, items: [] })
    const svc = serviceFor('public')
    expect(await svc.read({ text: 'x', template: 'school' })).toEqual({ ok: true, value: { summary: 'public' } })
    expect(tt.read).toHaveBeenCalledWith({ text: 'x', template: 'school' })
    expect(tt.appRead).not.toHaveBeenCalled()
    expect(svc.check).toBeDefined()
    expect(await svc.check!(mapleSetup())).toEqual({ ok: true, value: { fits: true, items: [] } })
  })

  it('uses the in-app twins inside SchoolMule, which have no quick check', async () => {
    tt.appRevise.mockResolvedValue({ setup: mapleSetup(), patch: [], summary: 'app' })
    const svc = serviceFor('app')
    const out = await svc.revise(mapleSetup(), 'Make Math 3 a week')
    expect(out).toMatchObject({ ok: true, value: { summary: 'app' } })
    expect(tt.appRevise).toHaveBeenCalledWith(mapleSetup(), 'Make Math 3 a week')
    expect(tt.revise).not.toHaveBeenCalled()
    expect(svc.check).toBeUndefined()
  })
})
