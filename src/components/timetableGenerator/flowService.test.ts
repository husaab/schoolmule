import { beforeEach, describe, expect, it, vi } from 'vitest'

const tt = vi.hoisted(() => ({ share: vi.fn(), unshare: vi.fn() }))
vi.mock('@/services/timetableService', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/services/timetableService')>()
  return { ...real, ...tt }
})

import { flowServiceFor } from './flowService'

beforeEach(() => {
  for (const fn of Object.values(tt)) fn.mockReset()
})

describe('flowService: share links', () => {
  it('turns a link off on the free page, with the backend words when it cannot', async () => {
    const svc = flowServiceFor('public')
    tt.unshare.mockResolvedValue({ ok: true })
    expect(await svc.unshare!('s1')).toEqual({ ok: true, value: { ok: true } })
    expect(tt.unshare).toHaveBeenCalledWith('s1')

    tt.unshare.mockResolvedValue({ rateLimited: true, message: 'Too many tries. Wait a minute.' })
    expect(await svc.unshare!('s1')).toEqual({ ok: false, rateLimited: true, message: 'Too many tries. Wait a minute.' })
    tt.unshare.mockResolvedValue({ workspaceExpired: true, message: 'Sign in again.' })
    expect(await svc.unshare!('s1')).toEqual({ ok: false, expired: true, message: 'Sign in again.' })
  })

  it('has no share links inside SchoolMule', () => {
    const svc = flowServiceFor('app')
    expect(svc.share).toBeUndefined()
    expect(svc.unshare).toBeUndefined()
  })
})
