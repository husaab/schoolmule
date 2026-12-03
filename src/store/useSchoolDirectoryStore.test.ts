// The /signup directory: the built-in list until the live one arrives; a read
// that hangs gives up, and a failed read is tried again on the next page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fetchSignupDirectory = vi.fn()
vi.mock('@/services/publicSchoolService', () => ({ fetchSignupDirectory: (signal?: AbortSignal) => fetchSignupDirectory(signal) }))

import { DIRECTORY_TIMEOUT_MS, useSchoolDirectoryStore } from './useSchoolDirectoryStore'
import { SIGNUP_SCHOOLS } from '@/lib/schoolUtils'

const live = [{ schoolCode: 'CEDARTESTSCHOOL', name: 'Cedar Test School', logoUrl: null }]

describe('useSchoolDirectoryStore', () => {
  beforeEach(() => {
    useSchoolDirectoryStore.setState({ schools: SIGNUP_SCHOOLS, status: 'idle' })
    fetchSignupDirectory.mockReset()
  })
  afterEach(() => vi.useRealTimers())

  it('replaces the built-in list with the live one, and reads it once', async () => {
    fetchSignupDirectory.mockResolvedValue(live)
    await useSchoolDirectoryStore.getState().load()
    await useSchoolDirectoryStore.getState().load()
    expect(useSchoolDirectoryStore.getState()).toMatchObject({ schools: live, status: 'live' })
    expect(fetchSignupDirectory).toHaveBeenCalledTimes(1)
  })

  it('gives up on a read that hangs and keeps the built-in list', async () => {
    vi.useFakeTimers()
    fetchSignupDirectory.mockImplementation((signal: AbortSignal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))))
    const loading = useSchoolDirectoryStore.getState().load()
    expect(useSchoolDirectoryStore.getState().status).toBe('loading')
    await vi.advanceTimersByTimeAsync(DIRECTORY_TIMEOUT_MS)
    await loading
    expect(useSchoolDirectoryStore.getState()).toMatchObject({ schools: SIGNUP_SCHOOLS, status: 'fallback' })
  })

  it('tries again after a failed read', async () => {
    fetchSignupDirectory.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(live)
    await useSchoolDirectoryStore.getState().load()
    expect(useSchoolDirectoryStore.getState().status).toBe('fallback')
    await useSchoolDirectoryStore.getState().load()
    expect(useSchoolDirectoryStore.getState()).toMatchObject({ schools: live, status: 'live' })
  })
})
