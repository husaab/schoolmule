import { beforeEach, describe, expect, it, vi } from 'vitest'

// The Hand out list, answered with as many orders as the test says.
let waiting = 4
vi.mock('@/services/shopHandoutService', () => ({
  listHandoutOrders: vi.fn(async () => ({ data: { orders: Array.from({ length: waiting }, (_, i) => ({ orderId: `o${i}` })), grades: [] } })),
}))

const { useShopHandoutStore, HANDOUT_FRESH_MS } = await import('./useShopHandoutStore')
const { useUserStore } = await import('./useUserStore')
const service = await import('@/services/shopHandoutService')

const signIn = (id: string, school = 'MAPLE') => useUserStore.setState({ user: { id, role: 'TEACHER', school } } as never)

beforeEach(() => {
  vi.mocked(service.listHandoutOrders).mockClear()
  useShopHandoutStore.setState({ waiting: null, loadedAt: 0, owner: null })
  waiting = 4
  signIn('t1')
  vi.useRealTimers()
})

describe('the hand-out count', () => {
  it('counts the whole list once and reuses it for a minute', async () => {
    await useShopHandoutStore.getState().load()
    await useShopHandoutStore.getState().load()
    expect(service.listHandoutOrders).toHaveBeenCalledTimes(1)
    expect(service.listHandoutOrders).toHaveBeenCalledWith()
    expect(useShopHandoutStore.getState().waiting).toBe(4)
  })

  it('reads it again after a minute, or when asked to', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-08T15:00:00Z') })
    await useShopHandoutStore.getState().load()
    vi.setSystemTime(Date.now() + HANDOUT_FRESH_MS + 1)
    await useShopHandoutStore.getState().load()
    await useShopHandoutStore.getState().load(true)
    expect(service.listHandoutOrders).toHaveBeenCalledTimes(3)
  })

  it('takes the count the Hand out screen just showed, without asking again', async () => {
    useShopHandoutStore.getState().setWaiting(9)
    await useShopHandoutStore.getState().load()
    expect(service.listHandoutOrders).not.toHaveBeenCalled()
    expect(useShopHandoutStore.getState().waiting).toBe(9)
  })

  it('another account never sees the last account’s count', async () => {
    await useShopHandoutStore.getState().load()
    signIn('t2', 'OTHER')
    waiting = 0
    const loading = useShopHandoutStore.getState().load()
    expect(useShopHandoutStore.getState().waiting).toBeNull()
    await loading
    expect(useShopHandoutStore.getState().waiting).toBe(0)
  })

  it('drops an answer that arrives after the account has changed', async () => {
    const loading = useShopHandoutStore.getState().load()
    signIn('t2', 'OTHER')
    await loading
    expect(useShopHandoutStore.getState().waiting).toBeNull()
  })
})
