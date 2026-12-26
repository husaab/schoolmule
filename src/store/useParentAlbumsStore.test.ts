import { beforeEach, describe, expect, it, vi } from 'vitest'

let refuse = false
let answer: unknown = [{ albumId: 'a1' }]
vi.mock('@/services/parentAlbumsService', () => ({ listParentAlbums: vi.fn(async () => { if (refuse) throw new Error('No'); return answer }) }))

const { useParentAlbumsStore, PARENT_ALBUMS_FRESH_MS } = await import('./useParentAlbumsStore')
const { useUserStore } = await import('./useUserStore')
const { useSchoolYearStore } = await import('./useSchoolYearStore')
const { listParentAlbums } = await import('@/services/parentAlbumsService')
const signIn = (id: string, role = 'PARENT') => useUserStore.setState({ user: { id, role, school: 'MAPLE' } } as never)
const load = (force?: boolean) => useParentAlbumsStore.getState().load(force)

beforeEach(() => {
  vi.mocked(listParentAlbums).mockClear()
  useParentAlbumsStore.setState({ albums: null, failed: false, loadedAt: 0, owner: null })
  useSchoolYearStore.setState({ selectedYearId: 'y1' } as never)
  answer = [{ albumId: 'a1' }]
  refuse = false
  signIn('p1')
  vi.useRealTimers()
})

describe('a parent’s albums', () => {
  it('are read once a minute, and when the page asks', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-26T15:00:00Z') })
    await load()
    await load()
    expect(listParentAlbums).toHaveBeenCalledTimes(1)
    await load(true)
    vi.setSystemTime(Date.now() + PARENT_ALBUMS_FRESH_MS + 1)
    await load()
    expect(listParentAlbums).toHaveBeenCalledTimes(3)
  })
  it('never show the last account’s, view’s or year’s', async () => {
    await load()
    signIn('p2')
    refuse = true
    await load()
    expect(useParentAlbumsStore.getState()).toMatchObject({ albums: null, failed: true })
    refuse = false
    useSchoolYearStore.setState({ selectedYearId: 'y0' } as never)
    answer = []
    await load()
    expect(useParentAlbumsStore.getState().albums).toEqual([])
  })
  it('drop an answer for someone who has signed out', async () => {
    const asked = load()
    signIn('p2')
    await asked
    expect(useParentAlbumsStore.getState().albums).toBeNull()
  })
  it('stay when a later read fails', async () => {
    await load()
    refuse = true
    await load(true)
    expect(useParentAlbumsStore.getState()).toMatchObject({ albums: [{ albumId: 'a1' }], failed: true })
  })
})
