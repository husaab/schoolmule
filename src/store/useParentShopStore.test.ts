import { beforeEach, describe, expect, it, vi } from 'vitest'

// The parent's shop, answered with whatever the test says; the call counts matter too.
const shopFor = (name: string, show = true) => ({ show, open: show, canTakeOrders: show, name, intro: null, closedMessage: null, schoolSlug: 'maple-grove', shopPath: '/maple-grove/shop', orders: [] })
let answer: unknown = shopFor('Maple Grove Shop')
let refuse = false
vi.mock('@/services/parentShopService', () => ({
  getParentShop: vi.fn(async () => {
    if (refuse) throw new Error('Not found')
    return { status: 'success', data: answer }
  }),
}))

const { useParentShopStore, parentShopOwner, PARENT_SHOP_FRESH_MS } = await import('./useParentShopStore')
const { useUserStore } = await import('./useUserStore')
const service = await import('@/services/parentShopService')

const signIn = (id: string, school = 'MAPLE', role = 'PARENT') => useUserStore.setState({ user: { id, role, school } } as never)

beforeEach(() => {
  vi.mocked(service.getParentShop).mockClear()
  useParentShopStore.setState({ shop: null, failed: false, loadedAt: 0, owner: null })
  answer = shopFor('Maple Grove Shop')
  refuse = false
  signIn('p1')
  vi.useRealTimers()
})

describe('the parent’s shop', () => {
  it('reads once and reuses it for a minute (the sidebar mounts with every page)', async () => {
    await useParentShopStore.getState().load()
    await useParentShopStore.getState().load()
    expect(service.getParentShop).toHaveBeenCalledTimes(1)
    expect(useParentShopStore.getState().shop).toMatchObject({ name: 'Maple Grove Shop', show: true })
  })

  it('reads again after a minute, or when the Shop page asks', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-01T15:00:00Z') })
    await useParentShopStore.getState().load()
    vi.setSystemTime(Date.now() + PARENT_SHOP_FRESH_MS + 1)
    await useParentShopStore.getState().load()
    await useParentShopStore.getState().load(true)
    expect(service.getParentShop).toHaveBeenCalledTimes(3)
  })

  it('asks once when two callers ask together', async () => {
    await Promise.all([useParentShopStore.getState().load(), useParentShopStore.getState().load(true)])
    expect(service.getParentShop).toHaveBeenCalledTimes(1)
  })

  it('another account, or another view of the same one, never sees the last one’s orders', async () => {
    await useParentShopStore.getState().load()
    expect(useParentShopStore.getState().shop?.name).toBe('Maple Grove Shop')

    signIn('p2', 'OTHER')
    answer = shopFor('Other Shop', false)
    const loading = useParentShopStore.getState().load()
    // Emptied before the new account's answer arrives, and read again although it is "fresh".
    expect(useParentShopStore.getState().shop).toBeNull()
    await loading
    expect(service.getParentShop).toHaveBeenCalledTimes(2)
    expect(useParentShopStore.getState()).toMatchObject({ owner: parentShopOwner({ id: 'p2', role: 'PARENT', school: 'OTHER' }), shop: { name: 'Other Shop', show: false } })

    // A teacher switching to their parent view is another owner too.
    signIn('p2', 'OTHER', 'TEACHER')
    void useParentShopStore.getState().load()
    expect(useParentShopStore.getState().shop).toBeNull()
  })

  it('drops an answer that arrives after the account has changed', async () => {
    const loading = useParentShopStore.getState().load()
    signIn('p2', 'OTHER')
    await loading
    expect(useParentShopStore.getState().shop).toBeNull()
  })

  it('a failed read hides nothing it knew, says so, and waits a minute before asking again', async () => {
    await useParentShopStore.getState().load()
    refuse = true
    await useParentShopStore.getState().load(true)
    expect(useParentShopStore.getState()).toMatchObject({ failed: true, shop: { name: 'Maple Grove Shop' } })
    await useParentShopStore.getState().load()
    expect(service.getParentShop).toHaveBeenCalledTimes(2)
    refuse = false
    await useParentShopStore.getState().load(true)
    expect(useParentShopStore.getState().failed).toBe(false)
  })

  it('nobody signed in: nothing is asked', async () => {
    useUserStore.setState({ user: null } as never)
    await useParentShopStore.getState().load(true)
    expect(service.getParentShop).not.toHaveBeenCalled()
  })
})
