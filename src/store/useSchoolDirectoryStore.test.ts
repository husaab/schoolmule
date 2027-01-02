// The /signup directory: the built-in list until the live one arrives; a read
// that hangs gives up, and a failed read is tried again on the next page. A
// school that isn't in the list is asked for by its own link, or by a search,
// and a question that got no answer is never taken for "there is none".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fetchSignupDirectory = vi.fn()
const findSchoolBySlug = vi.fn()
const searchSchools = vi.fn()
vi.mock('@/services/publicSchoolService', () => ({
  fetchSignupDirectory: (signal?: AbortSignal) => fetchSignupDirectory(signal),
  findSchoolBySlug: (slug: string, signal?: AbortSignal) => findSchoolBySlug(slug, signal),
  searchSchools: (q: string, signal?: AbortSignal) => searchSchools(q, signal),
}))

import { DIRECTORY_TIMEOUT_MS, schoolForSlug, schoolsForSearch, useSchoolDirectoryStore } from './useSchoolDirectoryStore'
import { SIGNUP_SCHOOLS } from '@/lib/schoolUtils'

// A read that never answers: it ends only when it is given up on.
const hangs = (signal: AbortSignal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))))

const live = [{ schoolCode: 'CEDARTESTSCHOOL', name: 'Cedar Test School', logoUrl: null }]

describe('useSchoolDirectoryStore', () => {
  beforeEach(() => {
    useSchoolDirectoryStore.setState({ schools: SIGNUP_SCHOOLS, status: 'idle', linked: new Map(), search: null })
    fetchSignupDirectory.mockReset()
    findSchoolBySlug.mockReset()
    searchSchools.mockReset()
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
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: true, failed: false })
      await store().load()
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: true, failed: false })
      const asking = store().resolveLink('MapleGrove')
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: true, failed: false })
      await asking
      expect(findSchoolBySlug).toHaveBeenCalledWith('maplegrove', expect.any(AbortSignal))
      expect(bySlug('MapleGrove')).toEqual({ school: maple, pending: false, failed: false })
    })

    it('still finds it when the list can’t be read', async () => {
      fetchSignupDirectory.mockRejectedValue(new Error('down'))
      findSchoolBySlug.mockResolvedValue(maple)
      await store().load()
      expect(store().status).toBe('fallback')
      await store().resolveLink('maplegrove')
      expect(bySlug('maplegrove')).toEqual({ school: maple, pending: false, failed: false })
    })

    it('a listed school needs no second question, and shows before the list arrives when it is built in', async () => {
      const [builtIn] = SIGNUP_SCHOOLS
      expect(bySlug(builtIn.schoolCode.toLowerCase())).toEqual({ school: builtIn, pending: false, failed: false })
      fetchSignupDirectory.mockResolvedValue(live)
      await store().load()
      expect(bySlug('cedartestschool')).toEqual({ school: live[0], pending: false, failed: false })
      expect(findSchoolBySlug).not.toHaveBeenCalled()
    })

    it('says there is no such school once the server has, asking once however many ask at the same time', async () => {
      fetchSignupDirectory.mockResolvedValue(live)
      findSchoolBySlug.mockResolvedValue(null)
      await store().load()
      await Promise.all([store().resolveLink('nosuchschool'), store().resolveLink('NoSuchSchool')])
      expect(bySlug('nosuchschool')).toEqual({ school: null, pending: false, failed: false })
      expect(findSchoolBySlug).toHaveBeenCalledTimes(1)
    })

    it('asks again when a page opens with a link that led nowhere: the school may have been made, or resumed, since', async () => {
      fetchSignupDirectory.mockResolvedValue(live)
      findSchoolBySlug.mockResolvedValueOnce(null).mockResolvedValueOnce(maple)
      await store().load()
      await store().resolveLink('maplegrove')
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: false, failed: false })

      // Nothing is said meanwhile: neither "no such school" nor "couldn't check". Two at once still ask once.
      const again = Promise.all([store().resolveLink('maplegrove'), store().resolveLink('maplegrove')])
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: true, failed: false })
      await again
      expect(bySlug('maplegrove')).toEqual({ school: maple, pending: false, failed: false })
      expect(findSchoolBySlug).toHaveBeenCalledTimes(2)

      // A school that was found is not asked for again.
      await store().resolveLink('maplegrove')
      expect(findSchoolBySlug).toHaveBeenCalledTimes(2)
    })

    it('a second look that gets no answer is not taken for "no such school"', async () => {
      fetchSignupDirectory.mockResolvedValue(live)
      findSchoolBySlug.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('down'))
      await store().load()
      await store().resolveLink('maplegrove')
      await store().resolveLink('maplegrove')
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: false, failed: true })
    })

    it('gives up on a link that hangs, says it couldn’t check rather than "no such school", and asks again', async () => {
      vi.useFakeTimers()
      fetchSignupDirectory.mockResolvedValue(live)
      findSchoolBySlug.mockImplementationOnce((_slug: string, signal: AbortSignal) => hangs(signal))
      await store().load()
      const asking = store().resolveLink('maplegrove')
      await vi.advanceTimersByTimeAsync(DIRECTORY_TIMEOUT_MS)
      await asking
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: false, failed: true })

      // The page stays put while it tries again, whichever way that ends.
      findSchoolBySlug.mockRejectedValueOnce(new Error('still down')).mockResolvedValueOnce(maple)
      const again = store().resolveLink('maplegrove')
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: false, failed: true })
      await again
      expect(bySlug('maplegrove')).toEqual({ school: null, pending: false, failed: true })
      await store().resolveLink('maplegrove')
      expect(bySlug('maplegrove')).toEqual({ school: maple, pending: false, failed: false })
      expect(findSchoolBySlug).toHaveBeenCalledTimes(3)
    })

    it('asks about a link named like something every object has', async () => {
      const odd = { schoolCode: 'CONSTRUCTOR', name: 'Constructor Test School', logoUrl: null }
      fetchSignupDirectory.mockResolvedValue(live)
      findSchoolBySlug.mockResolvedValue(odd)
      await store().load()
      expect(bySlug('constructor')).toEqual({ school: null, pending: true, failed: false })
      await store().resolveLink('constructor')
      expect(bySlug('constructor')).toEqual({ school: odd, pending: false, failed: false })
    })
  })

  describe('a search for schools that aren’t in the list', () => {
    const maple = { schoolCode: 'MAPLEGROVE', name: 'Maple Grove Academy', logoUrl: null }
    const store = () => useSchoolDirectoryStore.getState()
    const shown = (q: string) => schoolsForSearch(store(), q)
    beforeEach(() => useSchoolDirectoryStore.setState({ schools: live, status: 'live' }))

    it('asks from three letters on, and adds what is found', async () => {
      expect(shown('ma')).toEqual({ schools: [], searching: false, failed: false })
      expect(shown('maple')).toEqual({ schools: [], searching: true, failed: false })
      searchSchools.mockResolvedValue([maple])
      const asking = store().searchFor('maple')
      expect(shown('maple')).toEqual({ schools: [], searching: true, failed: false })
      await asking
      expect(shown(' maple ')).toEqual({ schools: [maple], searching: false, failed: false })
    })

    it('a search that fails is not "no match", and the list’s own matches still show', async () => {
      searchSchools.mockRejectedValue(new Error('School directory answered 429'))
      await store().searchFor('maple')
      expect(shown('maple')).toEqual({ schools: [], searching: false, failed: true })
      await store().searchFor('cedar')
      expect(shown('cedar')).toEqual({ schools: live, searching: false, failed: true })
      // Typing on starts a new question.
      expect(shown('cedar t')).toEqual({ schools: live, searching: true, failed: false })
      searchSchools.mockResolvedValue([maple])
      await store().searchFor('maple')
      expect(shown('maple')).toEqual({ schools: [maple], searching: false, failed: false })
    })

    it('gives up on a search that hangs', async () => {
      vi.useFakeTimers()
      searchSchools.mockImplementation((_q: string, signal: AbortSignal) => hangs(signal))
      const asking = store().searchFor('maple')
      await vi.advanceTimersByTimeAsync(DIRECTORY_TIMEOUT_MS)
      await asking
      expect(shown('maple')).toEqual({ schools: [], searching: false, failed: true })
    })

    it('drops a search that was cancelled, and an answer that comes after a newer question', async () => {
      const cancel = new AbortController()
      searchSchools.mockImplementationOnce((_q: string, signal: AbortSignal) => hangs(signal))
      const cancelled = store().searchFor('maple', cancel.signal)
      cancel.abort()
      await cancelled
      expect(shown('maple').failed).toBe(false)

      let answerFirst: (found: unknown[]) => void = () => {}
      searchSchools.mockImplementationOnce(() => new Promise((resolve) => { answerFirst = resolve })).mockResolvedValueOnce([])
      const first = store().searchFor('maple')
      await store().searchFor('birch')
      answerFirst([maple])
      await first
      expect(shown('birch')).toEqual({ schools: [], searching: false, failed: false })
      expect(shown('maple').searching).toBe(true)
    })
  })
})
