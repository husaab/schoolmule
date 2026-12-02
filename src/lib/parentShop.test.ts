import { describe, expect, it } from 'vitest'
import type { ParentOrder, ParentShop } from '@/services/types/shop'
import { isParentPath, isPublicShopPath, resolveRedirect, signInDetourFor } from './authRouting'
import { DEFAULT_CLOSED_MESSAGE } from './shop'
import { SHOP_CANT_ORDER, heldUntilLabel } from './shopCart'
import {
  FAMILY_PAYMENT_LABELS,
  PARENT_HOME_PATH,
  PARENT_SHOP_PATH,
  PAY_TIME_RAN_OUT,
  anyToFinish,
  canFinishPaying,
  familyPaymentWord,
  familyStatusChip,
  finishPayingHref,
  forWhomLabel,
  orderNextStep,
  owesOn,
  owingSummary,
  shopCardView,
  shopEntryShows,
} from './parentShop'

const NOW = new Date('2026-12-01T15:00:00Z')
const IN_AN_HOUR = '2026-12-01T16:00:00Z'
const AN_HOUR_AGO = '2026-12-01T14:00:00Z'

const order = (over: Partial<ParentOrder> = {}): ParentOrder => ({
  orderNumber: 1042,
  placedAt: '2026-12-01T14:30:00Z',
  status: 'new',
  payment: 'paid',
  method: 'card',
  fulfilment: 'pickup',
  itemsSummary: 'Polo shirt, navy · Youth M × 2 · Spirit hoodie · Youth L',
  itemCount: 3,
  forWhom: 'Noor',
  thumbUrl: null,
  totalCents: 8600,
  balanceCents: 0,
  payBy: null,
  holdUntil: null,
  cancelReason: null,
  orderPath: '/pay/tok-1042',
  token: 'tok-1042',
  ...over,
})

const awaiting = (over: Partial<ParentOrder> = {}) => order({ status: 'awaiting_payment', payment: 'to_pay', balanceCents: 8600, payBy: IN_AN_HOUR, ...over })
const office = (over: Partial<ParentOrder> = {}) => order({ method: 'office', payment: 'to_pay', totalCents: 6102, balanceCents: 6102, holdUntil: '2026-12-08T22:00:00Z', ...over })

const shop = (over: Partial<ParentShop> = {}): ParentShop => ({
  show: true,
  open: true,
  canTakeOrders: true,
  name: 'Maple Grove Shop',
  intro: 'Uniforms and spirit wear.',
  closedMessage: null,
  schoolSlug: 'maple-grove',
  shopPath: '/maple-grove/shop',
  orders: [],
  ...over,
})

describe('the parent’s Shop entry', () => {
  it('shows exactly when the server says so; unknown is hidden', () => {
    expect(shopEntryShows(shop())).toBe(true)
    expect(shopEntryShows(shop({ show: false }))).toBe(false)
    expect(shopEntryShows(null)).toBe(false)
    expect(shopEntryShows(undefined)).toBe(false)
    // A closed shop with an order to look at still shows (the server's rule).
    expect(shopEntryShows(shop({ open: false, show: true, orders: [order()] }))).toBe(true)
  })

  it('is a parent page, never a school called "parent"’s shop', () => {
    const who = (role: string) => ({ id: 'u1', role, isVerifiedEmail: true, isVerifiedSchool: true, permissions: [], isFullAdmin: false, accessRole: null })
    expect(isPublicShopPath(PARENT_SHOP_PATH)).toBe(false)
    expect(isParentPath(PARENT_SHOP_PATH)).toBe(true)
    expect(resolveRedirect(PARENT_SHOP_PATH, { hasToken: true, user: who('PARENT') })).toBeNull()
    // Signed out, the page is behind sign-in and comes back to it.
    expect(signInDetourFor(PARENT_SHOP_PATH, '')).toBe('/login?next=%2Fparent%2Fshop')
  })

  it('knows where the pages are', () => {
    expect(PARENT_SHOP_PATH).toBe('/parent/shop')
    expect(PARENT_HOME_PATH).toBe('/parent/dashboard')
    expect(finishPayingHref(order())).toBe('/pay/tok-1042?pay=1')
    expect(finishPayingHref(order({ orderPath: '/pay/tok?x=1' }))).toBe('/pay/tok?x=1&pay=1')
  })
})

describe('the shop’s card', () => {
  it('open: Open the shop goes to the storefront', () => {
    expect(shopCardView(shop())).toEqual({ openHref: '/maple-grove/shop', notice: null, closed: false })
  })

  it('open but unable to take orders: families can still look, and are told', () => {
    expect(shopCardView(shop({ canTakeOrders: false }))).toEqual({ openHref: '/maple-grove/shop', notice: SHOP_CANT_ORDER, closed: false })
  })

  it('closed: its own message, or the default one, and no button', () => {
    expect(shopCardView(shop({ open: false, closedMessage: 'Back in January.' }))).toEqual({ openHref: null, notice: 'Back in January.', closed: true })
    expect(shopCardView(shop({ open: false, closedMessage: '  ' }))).toEqual({ openHref: null, notice: DEFAULT_CLOSED_MESSAGE, closed: true })
  })

  it('a school without a link name has nothing to open', () => {
    expect(shopCardView(shop({ shopPath: null, schoolSlug: null }))).toEqual({ openHref: null, notice: SHOP_CANT_ORDER, closed: false })
  })
})

describe('an order’s status, from the family’s side', () => {
  it('uses the order page’s words', () => {
    expect(familyStatusChip(awaiting())).toEqual({ label: 'Waiting for payment', tone: 'act' })
    expect(familyStatusChip(order({ status: 'new' }))).toEqual({ label: 'Received', tone: 'progress' })
    expect(familyStatusChip(order({ status: 'ready' }))).toEqual({ label: 'Ready to pick up', tone: 'ready' })
    expect(familyStatusChip(order({ status: 'ready', fulfilment: 'send_home' }))).toEqual({ label: 'On its way home', tone: 'ready' })
    expect(familyStatusChip(order({ status: 'handed_over' }))).toEqual({ label: 'Picked up', tone: 'done' })
    expect(familyStatusChip(order({ status: 'handed_over', fulfilment: 'send_home' }))).toEqual({ label: 'Sent home', tone: 'done' })
    expect(familyStatusChip(order({ status: 'cancelled' }))).toEqual({ label: 'Cancelled', tone: 'off' })
  })

  it('a status from a newer server reads as with the school', () => {
    expect(familyStatusChip(order({ status: 'packing' as never }))).toEqual({ label: 'Received', tone: 'progress' })
  })
})

describe('what’s paid, from the family’s side', () => {
  it('has a word for each payment', () => {
    expect(FAMILY_PAYMENT_LABELS).toEqual({ paid: 'Paid', part_paid: 'Part paid', to_pay: 'To pay', refunded: 'Refunded', part_refunded: 'Part refunded' })
    expect(familyPaymentWord(order())).toEqual({ label: 'Paid', tone: 'done' })
    expect(familyPaymentWord(office())).toEqual({ label: 'To pay', tone: 'act' })
    expect(familyPaymentWord(office({ payment: 'part_paid', balanceCents: 4102 }))).toEqual({ label: 'Part paid', tone: 'act' })
    expect(familyPaymentWord(order({ status: 'cancelled', payment: 'refunded', cancelReason: 'refunded' }))).toEqual({ label: 'Refunded', tone: 'off' })
    expect(familyPaymentWord(order({ payment: 'part_refunded' }))).toEqual({ label: 'Part refunded', tone: 'off' })
  })

  it('says nothing about paying on a cancelled order nothing was paid on', () => {
    expect(familyPaymentWord(office({ status: 'cancelled', cancelReason: 'hold_expired', balanceCents: 0 }))).toBeNull()
  })
})

describe('what to do next', () => {
  it('a card order still waiting: Finish paying while its items are held', () => {
    const step = orderNextStep(awaiting(), NOW)
    expect(step).toEqual({ text: heldUntilLabel(IN_AN_HOUR), tone: 'act', action: { label: 'Finish paying', href: '/pay/tok-1042?pay=1' } })
    expect(canFinishPaying(awaiting(), NOW)).toBe(true)
  })

  it('a card order waiting with no time given still offers Finish paying', () => {
    expect(orderNextStep(awaiting({ payBy: null }), NOW)).toMatchObject({ text: '$86.00 is still to pay.', action: { label: 'Finish paying' } })
  })

  it('once its time has run out: no button, and nothing was charged', () => {
    expect(orderNextStep(awaiting({ payBy: AN_HOUR_AGO }), NOW)).toEqual({ text: PAY_TIME_RAN_OUT, tone: 'off', action: null })
    expect(canFinishPaying(awaiting({ payBy: AN_HOUR_AGO }), NOW)).toBe(false)
  })

  it('an unpaid office order: pay at the office by the day it’s held to', () => {
    expect(orderNextStep(office(), NOW)).toEqual({ text: 'Pay $61.02 at the office by Tuesday, December 8.', tone: 'act', action: null })
    expect(orderNextStep(office({ payment: 'part_paid', balanceCents: 4102 }), NOW).text).toBe('Pay $41.02 at the office by Tuesday, December 8.')
    expect(orderNextStep(office({ status: 'ready' }), NOW).text).toBe('Pay $61.02 at the office by Tuesday, December 8.')
    expect(orderNextStep(office({ holdUntil: null }), NOW).text).toBe('Pay $61.02 at the office.')
    expect(canFinishPaying(office(), NOW)).toBe(false)
  })

  it('paid: how the family gets it, as the order page says', () => {
    expect(orderNextStep(order({ status: 'new' }), NOW)).toEqual({ text: 'Pick it up at the office.', tone: 'progress', action: null })
    expect(orderNextStep(order({ status: 'ready' }), NOW)).toEqual({ text: 'Pick it up at the office.', tone: 'ready', action: null })
    expect(orderNextStep(order({ status: 'ready', fulfilment: 'send_home' }), NOW).text).toBe('It will be sent home with Noor.')
    expect(orderNextStep(order({ fulfilment: 'send_home', forWhom: 'Noor · Zayd' }), NOW).text).toBe('It will be sent home with Noor & Zayd.')
    expect(orderNextStep(order({ fulfilment: 'send_home', forWhom: null }), NOW).text).toBe('It will be sent home with your child.')
  })

  it('handed over: the chip says it all', () => {
    expect(orderNextStep(order({ status: 'handed_over' }), NOW)).toEqual({ text: null, tone: 'done', action: null })
  })

  it('cancelled: why, in the order page’s words', () => {
    expect(orderNextStep(order({ status: 'cancelled', cancelReason: 'office' }), NOW).text).toBe('The school cancelled this order.')
    expect(orderNextStep(office({ status: 'cancelled', cancelReason: 'hold_expired', balanceCents: 0 }), NOW).text).toBe('This order was cancelled because it wasn’t paid for at the office in time.')
    expect(orderNextStep(order({ status: 'cancelled', cancelReason: 'refunded', payment: 'refunded' }), NOW).text).toBe('This order was refunded and cancelled.')
    expect(orderNextStep(order({ status: 'cancelled', cancelReason: 'office' }), NOW).action).toBeNull()
  })

  it('says who it’s for', () => {
    expect(forWhomLabel(order({ forWhom: 'Noor · Zayd' }))).toBe('For Noor · Zayd')
    expect(forWhomLabel(order({ forWhom: null }))).toBeNull()
    expect(forWhomLabel(order({ forWhom: ' ' }))).toBeNull()
  })
})

describe('My orders at a glance', () => {
  it('adds up what is still owed', () => {
    const orders = [awaiting(), office(), order(), office({ status: 'cancelled', cancelReason: 'hold_expired' }), awaiting({ payBy: AN_HOUR_AGO })]
    expect(orders.map((o) => owesOn(o, NOW))).toEqual([8600, 6102, 0, 0, 0])
    expect(owingSummary(orders, NOW)).toEqual({ text: '$147.02 to pay', tone: 'act', cents: 14702 })
  })

  it('all paid, or nothing ordered yet', () => {
    expect(owingSummary([order(), order({ status: 'handed_over' })], NOW)).toEqual({ text: 'You’re all paid up', tone: 'done', cents: 0 })
    expect(owingSummary([], NOW)).toBeNull()
  })

  it('knows when Finish paying is the page’s main step', () => {
    expect(anyToFinish([order(), awaiting()], NOW)).toBe(true)
    expect(anyToFinish([order(), office(), awaiting({ payBy: AN_HOUR_AGO })], NOW)).toBe(false)
  })
})
