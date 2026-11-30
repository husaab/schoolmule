import { beforeEach, describe, expect, it, vi } from 'vitest'

// The meetings requests, answered with no events; only the call counts matter.
vi.mock('@/services/meetingsService', () => ({
  getParentMeetings: vi.fn(async () => ({ data: { events: [] } })),
  getMyMeetings: vi.fn(async () => ({ data: { events: [] } })),
  listMeetingEvents: vi.fn(async () => ({ data: { events: [] } })),
}))

const { useMeetingsStore, MEETINGS_FRESH_MS } = await import('./useMeetingsStore')
const { useUserStore } = await import('./useUserStore')
const { useSchoolYearStore } = await import('./useSchoolYearStore')
const service = await import('@/services/meetingsService')

const asParent = () => useUserStore.setState({ user: { id: 'u1', role: 'PARENT' } } as never)

beforeEach(() => {
  vi.mocked(service.getParentMeetings).mockClear()
  useMeetingsStore.getState().clear()
  useSchoolYearStore.setState({ selectedYearId: 'year-1' })
  asParent()
  vi.useRealTimers()
})

describe('the meetings store', () => {
  it('a page opening right after the sidebar\'s load reuses it', async () => {
    await useMeetingsStore.getState().load()
    await useMeetingsStore.getState().loadIfStale()
    expect(service.getParentMeetings).toHaveBeenCalledTimes(1)
  })

  it('a page opening later than MEETINGS_FRESH_MS loads again', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-30T15:00:00Z') })
    await useMeetingsStore.getState().load()
    vi.setSystemTime(Date.now() + MEETINGS_FRESH_MS + 1)
    await useMeetingsStore.getState().loadIfStale()
    expect(service.getParentMeetings).toHaveBeenCalledTimes(2)
  })

  it('a school year switch loads again, however recent the last load', async () => {
    await useMeetingsStore.getState().load()
    useSchoolYearStore.setState({ selectedYearId: 'year-2' })
    await useMeetingsStore.getState().loadIfStale()
    expect(service.getParentMeetings).toHaveBeenCalledTimes(2)
  })

  it('a page opening before anything loaded, or after a failed load, loads', async () => {
    await useMeetingsStore.getState().loadIfStale()
    expect(service.getParentMeetings).toHaveBeenCalledTimes(1)

    useMeetingsStore.getState().clear()
    vi.mocked(service.getParentMeetings).mockRejectedValueOnce(new Error('offline'))
    await useMeetingsStore.getState().load()
    expect(useMeetingsStore.getState().error).toBe('offline')
    await useMeetingsStore.getState().loadIfStale()
    expect(service.getParentMeetings).toHaveBeenCalledTimes(3)
  })

  it('pull to refresh (load(true)) always asks again', async () => {
    await useMeetingsStore.getState().load()
    await useMeetingsStore.getState().load(true)
    expect(service.getParentMeetings).toHaveBeenCalledTimes(2)
  })
})
