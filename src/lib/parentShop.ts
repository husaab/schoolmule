// The School Shop for families who use SchoolMule (slice 4): when the parent
// menu shows Shop, what the shop's card on /parent/shop offers, and how My
// orders words each order from the family's side (where it is, what is still
// owed, and the one thing to do next). The words are the storefront's and the
// order page's own (shopCart.ts), so a family reads the same thing on every
// screen. Pure, so the web and the app share it (parentShop.test.ts).

import { formatCents } from './paymentField'
import { DEFAULT_CLOSED_MESSAGE } from './shop'
import { SHOP_CANT_ORDER, cancelledSentence, getItLabel, heldUntilLabel, orderChip, orderSteps, payAtOfficeLabel } from './shopCart'
import { joinNames } from './meetings'
import type { OrderPayment, ParentOrder, ParentShop } from '@/services/types/shop'

// ─── Where things are ────────────────────────────────────────────────

/** Shop in the parent menu, with My orders. */
export const PARENT_SHOP_PATH = '/parent/shop'

/** Where "Back to SchoolMule" goes from the storefront. */
export const PARENT_HOME_PATH = '/parent/dashboard'

/** The order page with its payment form opened at once (the page's ?pay=1, as checkout uses). */
export const finishPayingHref = (order: Pick<ParentOrder, 'orderPath'>): string =>
  `${order.orderPath}${order.orderPath.includes('?') ? '&' : '?'}pay=1`

// ─── The menu entry ──────────────────────────────────────────────────

/**
 * Whether the parent menu shows Shop: the server's `show` (the shop is open,
 * or this parent has an order to look at). Unknown (not read yet, an older
 * server, a failed read) is hidden, so the entry never leads to nothing.
 */
export const shopEntryShows = (shop: Pick<ParentShop, 'show'> | null | undefined): boolean => shop?.show === true

// ─── The shop's card ─────────────────────────────────────────────────

export interface ShopCardView {
  /** Where Open the shop goes, or null when there's no shop to open. */
  openHref: string | null
  /** The closed message, or that the shop can't take orders just now. */
  notice: string | null
  closed: boolean
}

export function shopCardView(shop: Pick<ParentShop, 'open' | 'canTakeOrders' | 'closedMessage' | 'shopPath'>): ShopCardView {
  if (!shop.open) return { openHref: null, notice: shop.closedMessage?.trim() || DEFAULT_CLOSED_MESSAGE, closed: true }
  if (!shop.shopPath) return { openHref: null, notice: SHOP_CANT_ORDER, closed: false }
  // Open but unable to take orders (no way to pay): families can still look.
  return { openHref: shop.shopPath, notice: shop.canTakeOrders ? null : SHOP_CANT_ORDER, closed: false }
}

// ─── One order, from the family's side ───────────────────────────────

/**
 * The family's tones. act: their turn (pay); progress: with the school;
 * ready: ready for them, or on its way; done: picked up or paid; off:
 * cancelled, refunded, or nothing left to do.
 */
export type FamilyTone = 'act' | 'progress' | 'ready' | 'done' | 'off'

/** Waiting for payment, Received, Ready to pick up / On its way home, Picked up / Sent home, Cancelled. */
export function familyStatusChip(order: Pick<ParentOrder, 'status' | 'fulfilment' | 'method'>): { label: string; tone: FamilyTone } {
  switch (order.status) {
    case 'awaiting_payment':
      return { label: orderChip(order, false).label, tone: 'act' }
    case 'new':
      return { label: orderSteps(order)[0].label, tone: 'progress' }
    case 'ready':
      return { label: order.fulfilment === 'send_home' ? 'On its way home' : 'Ready to pick up', tone: 'ready' }
    case 'handed_over':
      return { label: orderSteps(order)[2].label, tone: 'done' }
    case 'cancelled':
      return { label: orderChip(order, false).label, tone: 'off' }
    default:
      // A status this build doesn't know yet: the school has it.
      return { label: orderSteps({ ...order, status: 'new' })[0].label, tone: 'progress' }
  }
}

/** The payment words a family sees, the same as their Payments page's. */
export const FAMILY_PAYMENT_LABELS: Record<OrderPayment, string> = {
  paid: 'Paid',
  part_paid: 'Part paid',
  to_pay: 'To pay',
  refunded: 'Refunded',
  part_refunded: 'Part refunded',
}

const PAYMENT_TONES: Record<OrderPayment, FamilyTone> = {
  paid: 'done',
  part_paid: 'act',
  to_pay: 'act',
  refunded: 'off',
  part_refunded: 'off',
}

/** Under the order's total: Paid, To pay, Refunded…; none for a cancelled order nothing was paid on. */
export function familyPaymentWord(order: Pick<ParentOrder, 'status' | 'payment'>): { label: string; tone: FamilyTone } | null {
  if (order.status === 'cancelled' && order.payment === 'to_pay') return null
  const label = FAMILY_PAYMENT_LABELS[order.payment]
  return label ? { label, tone: PAYMENT_TONES[order.payment] } : null
}

/** A card order still waiting for payment, while its items are held: Finish paying. */
export function canFinishPaying(order: Pick<ParentOrder, 'status' | 'method' | 'balanceCents' | 'payBy'>, now: Date = new Date()): boolean {
  if (order.status !== 'awaiting_payment' || order.method !== 'card' || order.balanceCents <= 0) return false
  return !order.payBy || new Date(order.payBy).getTime() > now.getTime()
}

/** A card order whose time to pay ran out (the server cancels it; nothing was charged). */
export const PAY_TIME_RAN_OUT = 'It wasn’t paid in time. Nothing was charged.'

export interface OrderNextStep {
  /** The line under the order, or null when its chip says it all. */
  text: string | null
  tone: FamilyTone
  /** Finish paying, when the order has a main button. */
  action: { label: string; href: string } | null
}

/** "Noor · Zayd" as the names the order page writes: "Noor & Zayd". */
const whoFrom = (forWhom: string | null): string | null => {
  const names = (forWhom ?? '').split('·').map((n) => n.trim()).filter(Boolean)
  return names.length ? joinNames(names) : null
}

/**
 * What to do next, in one line: finish paying a card order while its items
 * are held; pay at the office by the day it's held to; pick it up, or that
 * it will be sent home; why it was cancelled. Nothing once it's been handed
 * over (the chip says so).
 */
export function orderNextStep(order: ParentOrder, now: Date = new Date()): OrderNextStep {
  if (order.status === 'cancelled') return { text: cancelledSentence({ cancelReason: order.cancelReason }).text, tone: 'off', action: null }
  if (order.status === 'awaiting_payment') {
    if (!canFinishPaying(order, now)) return { text: PAY_TIME_RAN_OUT, tone: 'off', action: null }
    return {
      text: order.payBy ? heldUntilLabel(order.payBy) : `${formatCents(order.balanceCents)} is still to pay.`,
      tone: 'act',
      action: { label: 'Finish paying', href: finishPayingHref(order) },
    }
  }
  if (order.balanceCents > 0) {
    return {
      text: order.method === 'office' ? payAtOfficeLabel(order.balanceCents, order.holdUntil) : `${formatCents(order.balanceCents)} is still to pay.`,
      tone: 'act',
      action: null,
    }
  }
  if (order.status === 'handed_over') return { text: null, tone: 'done', action: null }
  return {
    text: getItLabel({ fulfilment: order.fulfilment, studentName: whoFrom(order.forWhom) }),
    tone: order.status === 'ready' ? 'ready' : 'progress',
    action: null,
  }
}

/** "For Noor · Zayd", or null when no item names a child. */
export const forWhomLabel = (order: Pick<ParentOrder, 'forWhom'>): string | null =>
  order.forWhom?.trim() ? `For ${order.forWhom.trim()}` : null

// ─── My orders, at a glance ──────────────────────────────────────────

/** Still owed on an order: not cancelled, and not a card order whose time ran out. */
export const owesOn = (order: ParentOrder, now: Date = new Date()): number =>
  order.status === 'cancelled' || order.balanceCents <= 0 || (order.status === 'awaiting_payment' && !canFinishPaying(order, now))
    ? 0
    : order.balanceCents

/**
 * Above My orders: "$61.02 to pay", or "You’re all paid up" (the Payments
 * page's words); null with no orders.
 */
export function owingSummary(orders: readonly ParentOrder[], now: Date = new Date()): { text: string; tone: FamilyTone; cents: number } | null {
  if (orders.length === 0) return null
  const cents = orders.reduce((sum, o) => sum + owesOn(o, now), 0)
  return cents > 0 ? { text: `${formatCents(cents)} to pay`, tone: 'act', cents } : { text: 'You’re all paid up', tone: 'done', cents: 0 }
}

/** Some order has Finish paying: that, not Open the shop, is the page's main button. */
export const anyToFinish = (orders: readonly ParentOrder[], now: Date = new Date()): boolean => orders.some((o) => canFinishPaying(o, now))
