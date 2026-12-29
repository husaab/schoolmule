// The /signup directory: the built-in list until the live one arrives; a read
// that hangs gives up, and a failed read is tried again on the next page. A
// school that isn't in the list is asked for by its own link.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fetchSignupDirectory = vi.fn()
const findSchoolBySlug = vi.fn()
vi.mock('@/services/publicSchoolService', () => ({
  fetchSignupDirectory: (signal?: AbortSignal) => fetchSignupDirectory(signal),
  findSchoolBySlug: (slug: string, signal?: AbortSignal) => findSchoolBySlug(slug, signal),
}))

import { DIRECTORY_TIMEOUT_MS, schoolForSlug, useSchoolDirectoryStore } from './useSchoolDirectoryStore'
import { SIGNUP_SCHOOLS } from '@/lib/schoolUtils'

const live = [{ schoolCode: 'CEDARTESTSCHOOL', name: 'Cedar Test School', logoUrl: null }]

describe('useSchoolDirectoryStore', () => {
  beforeEach(() => {
    useSchoolDirectoryStore.setState({ schools: SIGNUP_SCHOOLS, status: 'idle', linked: {} })
    fetchSignupDirectory.mockReset()
    findSchoolBySlug.mockReset()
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

  describe('a school that isn’t in the list, by its own link', () => {
    const maple = { schoolCode: 'MAPLEGROVE', name: 'Maple Grove Academy', logoUrl: null }
    const store = () => useSchoolDirectoryStore.getState()
    const bySlug = (slug: string) => schoolForSlug(store(), slug)

    it('waits for the list, then for the link, and finds it', async () => {
      fetchSignupDirectory.mockResolvedValue(live)
      findSchoolBySlug.mockResolvedValue(maple)
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: true })
      await store().load()
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: true })
      const asking = store().resolveLink('MapleGrove')
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: true })
      await asking
      expect(findSchoolBySlug).toHaveBeenCalledWith('maplegrove', expect.any(AbortSignal))
      expect(bySlug('MapleGrove')).toEqual({ school: maple, pending: false })
    })

    it('still finds it when the list can’t be read', async () => {
      fetchSignupDirectory.mockRejectedValue(new Error('down'))
      findSchoolBySlug.mockResolvedValue(maple)
      await store().load()
      expect(store().status).toBe('fallback')
      await store().resolveLink('maplegrove')
      expect(bySlug('maplegrove')).toEqual({ school: maple, pending: false })
    })

    it('a listed school needs no second question, and shows before the list arrives when it is built in', async () => {
      const [builtIn] = SIGNUP_SCHOOLS
      expect(bySlug(builtIn.schoolCode.toLowerCase())).toEqual({ school: builtIn, pending: false })
      fetchSignupDirectory.mockResolvedValue(live)
      await store().load()
      expect(bySlug('cedartestschool')).toEqual({ school: live[0], pending: false })
      expect(findSchoolBySlug).not.toHaveBeenCalled()
    })

    it('says there is no such school once the server has, and asks only once', async () => {
      fetchSignupDirectory.mockResolvedValue(live)
      findSchoolBySlug.mockResolvedValue(null)
      await store().load()
      await store().resolveLink('nosuchschool')
      await store().resolveLink('nosuchschool')
      expect(bySlug('nosuchschool')).toEqual({ school: null, pending: false })
      expect(findSchoolBySlug).toHaveBeenCalledTimes(1)
    })

    it('gives up on a link that hangs, and asks again next time', async () => {
      vi.useFakeTimers()
      fetchSignupDirectory.mockResolvedValue(live)
      findSchoolBySlug.mockImplementationOnce((_slug: string, signal: AbortSignal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))))
      await store().load()
      const asking = store().resolveLink('maplegrove')
      await vi.advanceTimersByTimeAsync(DIRECTORY_TIMEOUT_MS)
      await asking
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: false })
      findSchoolBySlug.mockResolvedValueOnce(maple)
      await store().resolveLink('maplegrove')
      expect(bySlug('maplegrove')).toEqual({ school: maple, pending: false })
    })
  })
})
