import { beforeEach, describe, expect, it, vi } from 'vitest'

// The shop summary, answered with whatever the test says; the call counts matter too.
let answer: { newOrders: number; shop: { path: string; open: boolean }; lowStockAt?: number } = { newOrders: 3, shop: { path: '/maple-grove/shop', open: true } }
vi.mock('@/services/shopService', () => ({
  getShopSummary: vi.fn(async () => ({ data: answer })),
}))

const { useShopOrdersStore, SHOP_ORDERS_FRESH_MS } = await import('./useShopOrdersStore')
const { useUserStore } = await import('./useUserStore')
const service = await import('@/services/shopService')

const signIn = (id: string, school = 'MAPLE') => useUserStore.setState({ user: { id, role: 'ADMIN', school } } as never)

beforeEach(() => {
  vi.mocked(service.getShopSummary).mockClear()
  useShopOrdersStore.setState({ newOrders: null, shopPath: null, lowStockAt: null, loadedAt: 0, owner: null })
  answer = { newOrders: 3, shop: { path: '/maple-grove/shop', open: true } }
  signIn('u1')
  vi.useRealTimers()
})

describe('the shop orders count', () => {
  it('reads the summary once and reuses it for a minute', async () => {
    await useShopOrdersStore.getState().load()
    await useShopOrdersStore.getState().load()
    expect(service.getShopSummary).toHaveBeenCalledTimes(1)
    expect(useShopOrdersStore.getState()).toMatchObject({ newOrders: 3, shopPath: '/maple-grove/shop' })
  })

  it('reads it again after a minute, or when asked to', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-01T15:00:00Z') })
    await useShopOrdersStore.getState().load()
    vi.setSystemTime(Date.now() + SHOP_ORDERS_FRESH_MS + 1)
    await useShopOrdersStore.getState().load()
    await useShopOrdersStore.getState().load(true)
    expect(service.getShopSummary).toHaveBeenCalledTimes(3)
  })

  it('a count set by a screen shows at once and still lets the link load', async () => {
    useShopOrdersStore.getState().setNewOrders(7)
    expect(useShopOrdersStore.getState().newOrders).toBe(7)
    expect(useShopOrdersStore.getState().shopPath).toBeNull()
    await useShopOrdersStore.getState().load()
    expect(service.getShopSummary).toHaveBeenCalledTimes(1)
    expect(useShopOrdersStore.getState().shopPath).toBe('/maple-grove/shop')
  })

  it('another account never sees the last account’s count', async () => {
    await useShopOrdersStore.getState().load()
    expect(useShopOrdersStore.getState().newOrders).toBe(3)

    signIn('u2', 'OTHER')
    answer = { newOrders: 0, shop: { path: '/other/shop', open: false } }
    const loading = useShopOrdersStore.getState().load()
    // Emptied before the new account's answer arrives, and read again although it is "fresh".
    expect(useShopOrdersStore.getState().newOrders).toBeNull()
    await loading
    expect(service.getShopSummary).toHaveBeenCalledTimes(2)
    expect(useShopOrdersStore.getState()).toMatchObject({ newOrders: 0, shopPath: '/other/shop' })
  })

  it('keeps the school’s low mark from the summary (none from an older answer)', async () => {
    await useShopOrdersStore.getState().load()
    expect(useShopOrdersStore.getState().lowStockAt).toBeNull()
    answer = { ...answer, lowStockAt: 6 }
    await useShopOrdersStore.getState().load(true)
    expect(useShopOrdersStore.getState().lowStockAt).toBe(6)
  })

  it('drops an answer that arrives after the account has changed', async () => {
    const loading = useShopOrdersStore.getState().load()
    signIn('u2', 'OTHER')
    await loading
    expect(useShopOrdersStore.getState().newOrders).toBeNull()
  })
})
