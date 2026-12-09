// The office's shop orders (slice 3): how an order's status and payment are
// worded, the list's summary lines and tiles, what the order panel offers
// next, the handed-over maths behind the tick boxes and steppers, date ranges
// for Totals by item, packing-slip order and the CSVs' file names; and from
// slice 5, counter orders' words, when the order screen offers paying by card
// on their phone, and the Hand out screen's filters and empty states. Pure, so
// the web and the app share it (shopOrders.test.ts). The server decides every
// change and answers with the whole order; these only say what to show and
// what to offer until it does.

import { formatCents, parseDollars } from './paymentField'
import type { ChipTone } from './shop'
import type {
  HandOverInput,
  HandoutLine,
  HandoutOrder,
  ItemTotal,
  OrderCounts,
  OrderPayment,
  OrderStatus,
  OrderTiles,
  PackingSlip,
  ShopFulfilment,
  ShopOrderDetail,
  ShopOrderLine,
  ShopOrderRow,
  SwapOption,
} from '@/services/types/shop'

// ─── Where things are ────────────────────────────────────────────────

export const SCHOOL_TIME_ZONE = 'America/Toronto'
export const ORDERS_PATH = '/admin-panel/shop/orders'
/** Selling at the counter (slice 5). A static segment, so it never reads as an order id. */
export const NEW_ORDER_PATH = `${ORDERS_PATH}/new`
/** The Hand out screen (shop.handout or shop, slice 5). */
export const HANDOUT_PATH = '/admin-panel/shop/hand-out'

export const orderHref = (orderId: string): string => `${ORDERS_PATH}/${encodeURIComponent(orderId)}`

/** The order just made at the counter for "card on their phone": its QR code and link come first. */
export const orderPayHref = (orderId: string): string => `${orderHref(orderId)}?pay=1`

/** The packing slips for these orders, or for every order with a status. */
export const slipsHref = (which: { ids: readonly string[] } | { status: OrderStatus }): string =>
  'ids' in which
    ? `${ORDERS_PATH}/slips?ids=${which.ids.map(encodeURIComponent).join(',')}`
    : `${ORDERS_PATH}/slips?status=${which.status}`

export const TOTALS_PATH = `${ORDERS_PATH}/totals`
export const productEditorHref = (productId: string): string => `/admin-panel/shop/products/${encodeURIComponent(productId)}`
export const QR_POSTER_PATH = '/admin-panel/shop/settings/poster'

// ─── The server's limits and words ───────────────────────────────────

export const OFFICE_NOTE_MAX = 1000
export const CANCEL_NOTE_MAX = 500
export const PAYMENT_NOTE_MAX = 500
export const BULK_MAX = 100

/** 409 PAID on cancelling an order with money on it. */
export const PAID_REFUSAL = 'This order has been paid. Refund it in Finance → Payments; a full refund cancels the order.'
/** 409 DIFFERENT_PRICE on a swap. */
export const DIFFERENT_PRICE = 'That size has a different price. Refund this one and place a new order.'

// ─── Small words ─────────────────────────────────────────────────────

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** "3 new orders", "1 new order", "No new orders". */
export const newOrdersLine = (n: number): string => (n > 0 ? plural(n, 'new order') : 'No new orders')

// ─── Status and payment ──────────────────────────────────────────────

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'New',
  ready: 'Ready',
  handed_over: 'Handed over',
  cancelled: 'Cancelled',
}

const STATUS_TONES: Record<OrderStatus, ChipTone> = {
  new: 'info',
  ready: 'warn',
  handed_over: 'good',
  cancelled: 'muted',
}

/** New (cyan: someone needs to start on it), Ready (amber: waiting for the family), Handed over, Cancelled. */
export const orderStatusChip = (status: OrderStatus): { label: string; tone: ChipTone } => ({
  label: ORDER_STATUS_LABELS[status] ?? status,
  tone: STATUS_TONES[status] ?? 'neutral',
})

export const ORDER_PAYMENT_LABELS: Record<OrderPayment, string> = {
  paid: 'Paid',
  part_paid: 'Part paid',
  to_pay: 'To pay at the office',
  refunded: 'Refunded',
  part_refunded: 'Part refunded',
}

const PAYMENT_TONES: Record<OrderPayment, ChipTone> = {
  paid: 'good',
  part_paid: 'warn',
  to_pay: 'warn',
  refunded: 'muted',
  part_refunded: 'neutral',
}

export const orderPaymentChip = (payment: OrderPayment): { label: string; tone: ChipTone } => ({
  label: ORDER_PAYMENT_LABELS[payment] ?? payment,
  tone: PAYMENT_TONES[payment] ?? 'neutral',
})

/** The payment to show: none for a cancelled order nothing was paid on (it has nothing to pay any more). */
export const shownPayment = (o: { status: OrderStatus; payment: OrderPayment }): OrderPayment | null =>
  o.status === 'cancelled' && o.payment === 'to_pay' ? null : o.payment

export const NOTHING_PAID = 'Nothing paid'

// ─── The list's tabs ─────────────────────────────────────────────────

export type OrderTab = OrderStatus | 'all'

export const ORDER_TABS: readonly { tab: OrderTab; label: string }[] = [
  { tab: 'new', label: 'New' },
  { tab: 'ready', label: 'Ready' },
  { tab: 'handed_over', label: 'Handed over' },
  { tab: 'cancelled', label: 'Cancelled' },
  { tab: 'all', label: 'All' },
]

export const isOrderTab = (value: string | null | undefined): value is OrderTab =>
  ORDER_TABS.some((t) => t.tab === value)

/** The status the list asks for: none for All. */
export const tabStatus = (tab: OrderTab): OrderStatus | null => (tab === 'all' ? null : tab)

/** "New · 4" (the counts ignore the search). */
export function orderTabLabel(tab: OrderTab, counts: OrderCounts | null | undefined): string {
  const label = ORDER_TABS.find((t) => t.tab === tab)?.label ?? tab
  return counts ? `${label} · ${counts[tab] ?? 0}` : label
}

/** What an empty tab says. */
export const EMPTY_ORDER_TAB: Record<OrderTab, { title: string; description: string }> = {
  new: { title: 'Nothing new', description: 'New orders show here as families place them. A card order shows once it’s paid.' },
  ready: { title: 'Nothing waiting', description: 'Orders you mark ready wait here until they’re handed over.' },
  handed_over: { title: 'Nothing handed over yet', description: 'An order moves here once every item has been handed over.' },
  cancelled: { title: 'No cancelled orders', description: 'Orders cancelled by the office, refunded, or not paid for at the office in time show here.' },
  all: { title: 'No orders', description: 'Every order that reaches the office shows here.' },
}

// ─── Dates and times, in school time ─────────────────────────────────

const parts = (iso: string, opts: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_TIME_ZONE, ...opts }).format(new Date(iso))

const yearOf = (iso: string): string => parts(iso, { year: 'numeric' })

/** "Nov 27", with the year when it isn't this year: "Nov 27, 2025". */
export function orderDay(iso: string, now: Date = new Date()): string {
  const day = parts(iso, { month: 'short', day: 'numeric' })
  return yearOf(iso) === yearOf(now.toISOString()) ? day : `${day}, ${yearOf(iso)}`
}

/** "Nov 27, 10:32 a.m." */
export function orderTime(iso: string, now: Date = new Date()): string {
  const time = parts(iso, { hour: 'numeric', minute: '2-digit' })
  return `${orderDay(iso, now)}, ${time}`
}

/** "Tue, Dec 8". */
export const weekdayDay = (iso: string): string => parts(iso, { weekday: 'short', month: 'short', day: 'numeric' })

/** "Held until Tue, Dec 8" for an unpaid pay-at-the-office order. */
export const holdLabel = (holdUntil: string | null | undefined): string | null =>
  holdUntil ? `Held until ${weekdayDay(holdUntil)}` : null

// ─── How the family gets it ──────────────────────────────────────────

export const fulfilmentShort = (f: ShopFulfilment): string => (f === 'send_home' ? 'Sent home' : 'Pickup')

export const fulfilmentLong = (f: ShopFulfilment): string =>
  f === 'send_home' ? 'Sent home with the student' : 'Pickup at the office'

// ─── The list's rows and tiles ───────────────────────────────────────

/** "2 of 3 handed over", "All 3 handed over", or null when nothing is. */
export function handedOverProgress(handed: number, total: number): string | null {
  if (handed <= 0 || total <= 0) return null
  if (handed >= total) return total === 1 ? 'Handed over' : `All ${total} handed over`
  return `${handed} of ${total} handed over`
}

export interface RowSummary {
  /** "#1042" */
  number: string
  /** "Nov 27" */
  placed: string
  /** "Layla Haddad", or "Omar Ali (guest)". */
  buyer: string
  forWhom: string
  items: string
  getBy: string
  /** "1 of 3 handed over" while part handed over (never on a cancelled order). */
  progress: string | null
  /** "Held until Tue, Dec 8" while it waits to be paid at the office. */
  hold: string | null
  /** A counter order: "by Sara Ahmed" (or "" when the person is gone); null for an online order. */
  counterBy: string | null
}

// ─── Made at the counter (slice 5) ───────────────────────────────────

export const COUNTER_CHIP = 'Counter'

export const isCounterOrder = (row: Pick<ShopOrderRow, 'channel'>): boolean => row.channel === 'counter'

/** "by Sara Ahmed" beside the Counter chip; "" when the staff member's name is gone; null for an online order. */
export const counterByLine = (row: Pick<ShopOrderRow, 'channel' | 'placedBy'>): string | null =>
  isCounterOrder(row) ? (row.placedBy?.trim() ? `by ${row.placedBy.trim()}` : '') : null

/** The Orders list's Counter filter, as the URL keeps it. */
export const COUNTER_FILTER = 'counter'

export function rowSummary(row: ShopOrderRow, now: Date = new Date()): RowSummary {
  const partly = row.status !== 'cancelled' && row.status !== 'handed_over'
  return {
    number: `#${row.orderNumber}`,
    placed: orderDay(row.placedAt, now),
    // A counter order has no family account behind it either, but it isn't a guest's.
    buyer: row.guest && !isCounterOrder(row) ? `${row.buyerName} (guest)` : row.buyerName,
    forWhom: row.forWhom || '—',
    items: row.itemsSummary,
    getBy: fulfilmentShort(row.fulfilment),
    progress: partly ? handedOverProgress(row.handedOverCount, row.itemCount) : null,
    hold: row.status !== 'cancelled' && row.balanceCents > 0 && row.method === 'office' ? holdLabel(row.holdUntil) : null,
    counterBy: counterByLine(row),
  }
}

export interface OrderTile {
  key: keyof Pick<OrderTiles, 'newOrders' | 'readyWaiting' | 'toCollectCents' | 'soldThisMonthCents'>
  value: string
  label: string
  tone: 'cyan' | 'slate' | 'amber' | 'emerald'
}

/** The four tiles above the list. */
export function orderTiles(t: OrderTiles): OrderTile[] {
  return [
    { key: 'newOrders', value: String(t.newOrders), label: t.newOrders === 1 ? 'New order' : 'New orders', tone: 'cyan' },
    { key: 'readyWaiting', value: String(t.readyWaiting), label: 'Ready, waiting to be handed over', tone: 'slate' },
    { key: 'toCollectCents', value: formatCents(t.toCollectCents), label: `To collect at the office · ${plural(t.toCollectOrders, 'order')}`, tone: 'amber' },
    { key: 'soldThisMonthCents', value: formatCents(t.soldThisMonthCents), label: `Sold this month · ${plural(t.soldThisMonthOrders, 'order')}`, tone: 'emerald' },
  ]
}

/** The toast after "Mark ready and email" on ticked rows. */
export function bulkReadyMessage({ ready, skipped }: { ready: number; skipped: number }, notify = true): string {
  const done = ready === 0 ? 'No orders marked ready' : `${plural(ready, 'order')} marked ready${notify ? ', families emailed' : ''}`
  if (skipped === 0) return done
  return `${done}. ${skipped === 1 ? '1 wasn’t new, so it was left as it was.' : `${skipped} weren’t new, so they were left as they were.`}`
}

// ─── Handed-over maths ───────────────────────────────────────────────

/** A count for a line: a whole number from 0 to its quantity. */
export const clampHandedOver = (n: number, quantity: number): number =>
  Math.max(0, Math.min(quantity, Number.isFinite(n) ? Math.round(n) : 0))

export const lineRemaining = (line: Pick<ShopOrderLine, 'quantity' | 'handedOver'>): number =>
  Math.max(0, line.quantity - line.handedOver)

export function handedOverTotals(lines: readonly Pick<ShopOrderLine, 'quantity' | 'handedOver'>[]): { handed: number; total: number; remaining: number } {
  let handed = 0
  let total = 0
  for (const l of lines) {
    total += l.quantity
    handed += Math.min(l.handedOver, l.quantity)
  }
  return { handed, total, remaining: total - handed }
}

export const allHandedOver = (lines: readonly Pick<ShopOrderLine, 'quantity' | 'handedOver'>[]): boolean =>
  lines.length > 0 && lines.every((l) => l.handedOver >= l.quantity)

/** "Nov 28 · Ms Torres" under a handed-over line. */
export function lineHandedOverMeta(line: Pick<ShopOrderLine, 'handedOver' | 'handedOverAt' | 'handedOverBy'>, now: Date = new Date()): string | null {
  if (line.handedOver <= 0 || !line.handedOverAt) return null
  return [orderDay(line.handedOverAt, now), line.handedOverBy].filter(Boolean).join(' · ')
}

/** The lines with one line's handed-over count set (clamped). */
export function applyHandOver<L extends Pick<ShopOrderLine, 'lineId' | 'quantity' | 'handedOver'>>(lines: readonly L[], lineId: string, handedOver: number): L[] {
  return lines.map((l) => (l.lineId === lineId ? { ...l, handedOver: clampHandedOver(handedOver, l.quantity) } : l))
}

/** Every line fully handed over. */
export const handOverAll = <L extends Pick<ShopOrderLine, 'quantity' | 'handedOver'>>(lines: readonly L[]): L[] =>
  lines.map((l) => ({ ...l, handedOver: l.quantity }))

/**
 * Where the order will stand once these counts are saved (the server's rule):
 * all handed over makes it Handed over; taking one back from Handed over
 * makes it Ready; otherwise New and Ready stay as they are.
 */
export function statusAfterHandOver(status: OrderStatus, lines: readonly Pick<ShopOrderLine, 'quantity' | 'handedOver'>[]): OrderStatus {
  if (status === 'cancelled') return status
  if (allHandedOver(lines)) return 'handed_over'
  return status === 'handed_over' ? 'ready' : status
}

/** Counts the office has set on screen and not yet had answered, by line. */
export type PendingHandOver = Readonly<Record<string, number>>

/** The lines as shown: the server's, with the counts still on their way. */
export function withPending<L extends Pick<ShopOrderLine, 'lineId' | 'quantity' | 'handedOver'>>(lines: readonly L[], pending: PendingHandOver): L[] {
  return lines.map((l) => (l.lineId in pending ? { ...l, handedOver: clampHandedOver(pending[l.lineId], l.quantity) } : l))
}

/** The body for every count still to send. */
export const handOverBody = (pending: PendingHandOver): HandOverInput => ({
  lines: Object.entries(pending).map(([lineId, handedOver]) => ({ lineId, handedOver })),
})

/**
 * After an answer: the counts changed again since `sent` went out (still to
 * send), dropping the ones the answer already carries.
 */
export function settlePending(pending: PendingHandOver, sent: PendingHandOver): Record<string, number> {
  const left: Record<string, number> = {}
  for (const [lineId, n] of Object.entries(pending)) if (sent[lineId] !== n) left[lineId] = n
  return left
}

// ─── What the order panel offers ─────────────────────────────────────

export type OrderAction = 'ready' | 'handOverRest' | 'backToNew' | 'recordPayment' | 'resendReceived' | 'resendReady' | 'cancel'

export interface PanelActions {
  /** The one obvious next step, or null when there is none. */
  primary: OrderAction | null
  /** Shown beside it. */
  secondary: OrderAction[]
  /** Rarely used: in the More menu. */
  more: OrderAction[]
}

type PanelOrder = Pick<ShopOrderDetail, 'status' | 'can'> & { lines: readonly Pick<ShopOrderLine, 'quantity' | 'handedOver'>[] }

/**
 * A New order's main button is Mark ready; a Ready one's is Mark the rest
 * handed over; an order fully handed over with money still owed offers
 * Record a payment. Cancel and the emails are always in More (Cancel only
 * while the order isn't cancelled; with money on it, its dialog says why it
 * can't be).
 */
export function panelActions(order: PanelOrder): PanelActions {
  const { can } = order
  const remaining = handedOverTotals(order.lines).remaining
  const handOver = can.handOver && remaining > 0 && order.status !== 'cancelled'
  let primary: OrderAction | null = null
  if (can.ready) primary = 'ready'
  else if (handOver) primary = 'handOverRest'
  else if (can.recordPayment) primary = 'recordPayment'

  const secondary: OrderAction[] = []
  if (primary !== 'handOverRest' && handOver) secondary.push('handOverRest')
  if (can.backToNew) secondary.push('backToNew')
  if (primary !== 'recordPayment' && can.recordPayment) secondary.push('recordPayment')

  const more: OrderAction[] = []
  if (can.resendReceived) more.push('resendReceived')
  if (can.resendReady) more.push('resendReady')
  if (order.status !== 'cancelled') more.push('cancel')
  return { primary, secondary, more }
}

/** A button's words. Mark the rest handed over reads "Mark all handed over" while nothing is. */
export function actionLabel(action: OrderAction, lines: readonly Pick<ShopOrderLine, 'quantity' | 'handedOver'>[] = []): string {
  switch (action) {
    case 'ready':
      return 'Mark ready'
    case 'handOverRest':
      return handedOverTotals(lines).handed === 0 ? 'Mark all handed over' : 'Mark the rest handed over'
    case 'backToNew':
      return 'Back to new'
    case 'recordPayment':
      return 'Record a payment'
    case 'resendReceived':
      return 'Email the order again'
    case 'resendReady':
      return 'Email “it’s ready” again'
    case 'cancel':
      return 'Cancel order'
  }
}

/** Why this order can't be cancelled, or null when it can be (or already is). */
export function cancelBlock(order: Pick<ShopOrderDetail, 'status' | 'can' | 'amountPaidCents'>): string | null {
  if (order.status === 'cancelled' || order.can.cancel) return null
  return order.amountPaidCents > 0 ? PAID_REFUSAL : 'This order can’t be cancelled now.'
}

/** "Cancelled Nov 30 by the office", for the panel's banner. */
export function cancelledLine(order: Pick<ShopOrderDetail, 'cancelledAt' | 'cancelReason'>, now: Date = new Date()): string {
  const when = order.cancelledAt ? ` ${orderDay(order.cancelledAt, now)}` : ''
  if (order.cancelReason === 'refunded') return `Refunded and cancelled${when}`
  if (order.cancelReason === 'hold_expired') return `Cancelled${when}: it wasn’t paid for at the office in time`
  if (order.cancelReason === 'office') return `Cancelled${when} by the office`
  return `Cancelled${when}`
}

// ─── Money on the order ──────────────────────────────────────────────

const BRANDS: Record<string, string> = { visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex', discover: 'Discover', interac: 'Interac' }

/** "Visa ending 4242", or null without a card. */
export function cardLabel(card: { brand: string | null; last4: string | null } | null | undefined): string | null {
  if (!card) return null
  const brand = (card.brand && BRANDS[card.brand.toLowerCase()]) || 'Card'
  return card.last4 ? `${brand} ending ${card.last4}` : brand
}

/** The Payment line of the details. */
export function paymentSummary(o: Pick<ShopOrderDetail, 'status' | 'payment' | 'totalCents' | 'balanceCents' | 'amountPaidCents' | 'amountRefundedCents' | 'card'>): string {
  const card = cardLabel(o.card)
  if (!shownPayment(o)) return NOTHING_PAID
  switch (o.payment) {
    case 'paid':
      return [formatCents(o.amountPaidCents || o.totalCents), card ?? 'paid'].join(' · ')
    case 'part_paid':
      return `${formatCents(o.amountPaidCents)} of ${formatCents(o.totalCents)} paid · ${formatCents(o.balanceCents)} still to pay`
    case 'to_pay':
      return `${formatCents(o.balanceCents)} to pay at the office`
    case 'refunded':
      return `${formatCents(o.amountRefundedCents)} refunded${card ? ` · ${card}` : ''}`
    case 'part_refunded':
      return `${formatCents(o.amountPaidCents)} paid · ${formatCents(o.amountRefundedCents)} refunded`
  }
}

export const PAYMENT_KINDS: readonly { kind: 'cash' | 'cheque' | 'other'; label: string }[] = [
  { kind: 'cash', label: 'Cash' },
  { kind: 'cheque', label: 'Cheque' },
  { kind: 'other', label: 'Other' },
]

/** What's wrong with the amount typed, or null. The server checks again (TOO_MUCH, NOTHING_OWED). */
export function paymentAmountProblem(text: string, balanceCents: number): string | null {
  if (balanceCents <= 0) return 'There is nothing left to pay on this order.'
  const cents = parseDollars(text)
  if (cents === null || cents <= 0) return 'Enter the amount received.'
  if (cents > balanceCents) return `That’s more than is still owed. They owe ${formatCents(balanceCents)}.`
  return null
}

/** The email on an order, or null for a counter order made without one ('' counts as none). */
export const orderEmail = (o: { buyerEmail?: string | null }): string | null => o.buyerEmail?.trim() || null

/** The receipt line under Record a payment. */
export const receiptLine = (o: { buyerEmail?: string | null }): string => {
  const email = orderEmail(o)
  return email ? `A receipt is emailed to ${email}.` : 'There’s no email on this order, so no receipt is sent.'
}

// ─── Paying by card on their own phone (slice 5) ─────────────────────

/** 409 PAYMENTS_UNAVAILABLE, for the pay link and a counter order's "card on their phone". */
export const PAYMENTS_UNAVAILABLE = 'Your school isn’t taking card payments right now.'

/**
 * Whether the order screen asks for the pay link ("Pay by card on their
 * phone"): something is still owed, it isn't cancelled, and the server
 * hasn't said the family can't pay by card now (`can.payByCard: false`, for
 * a school that isn't taking cards). An older server says nothing; then the
 * link is asked for and a refusal (409 NOTHING_OWED or PAYMENTS_UNAVAILABLE)
 * keeps the block hidden.
 */
export const payLinkWanted = (
  o: Pick<ShopOrderRow, 'status' | 'balanceCents'> & { can?: { payByCard?: boolean } },
): boolean => o.status !== 'cancelled' && o.balanceCents > 0 && o.can?.payByCard !== false

/** While the office waits at the counter for a family to pay on their phone: how often, and for how long, the order is read again. */
export const PAY_WATCH_EVERY_MS = 4000
export const PAY_WATCH_FOR_MS = 15 * 60 * 1000

// ─── Hand out (slice 5) ──────────────────────────────────────────────

/** 409 NOT_PAID, and the state of an unpaid order on the Hand out screen. */
export const NOT_PAID_HANDOUT = 'Not paid yet. The office takes payment.'

export const HANDOUT_FULFILMENT: readonly { value: ShopFulfilment | null; label: string }[] = [
  { value: null, label: 'All' },
  { value: 'pickup', label: 'Pickup' },
  { value: 'send_home', label: 'Sent home' },
]

export const isFulfilment = (value: string | null | undefined): value is ShopFulfilment => value === 'pickup' || value === 'send_home'

/** "Grade 5", "JK". */
export const gradeName = (grade: string | null | undefined): string => {
  const g = (grade ?? '').trim()
  return /^\d+$/.test(g) ? `Grade ${g}` : g
}

/** The grade chips, in school order (JK, SK, 1 … 12, then the rest), once each. */
export function sortGrades(grades: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>()
  const list: string[] = []
  for (const g of grades) {
    const t = (g ?? '').trim()
    if (t && !seen.has(t)) {
      seen.add(t)
      list.push(t)
    }
  }
  return list.sort((a, b) => {
    const [ra, rb] = [gradeRank(a), gradeRank(b)]
    if (ra[0] !== rb[0]) return ra[0] - rb[0]
    return ra[1] < rb[1] ? -1 : ra[1] > rb[1] ? 1 : 0
  })
}

/** "Grade 5", or "Grade 5 · Grade 2" for an order for two children. */
export const handoutGrades = (o: Pick<HandoutOrder, 'grades'>): string => sortGrades(o.grades).map(gradeName).join(' · ')

/** Lines name their student only when the order is for more than one. */
export function handoutLineStudent(o: Pick<HandoutOrder, 'lines'>, line: Pick<HandoutLine, 'studentName'>): string | null {
  const names = new Set(o.lines.map((l) => l.studentName).filter(Boolean))
  return names.size > 1 && line.studentName ? line.studentName : null
}

/** "12 orders waiting", "1 order waiting", "Nothing waiting". */
export const waitingLine = (n: number): string => (n > 0 ? `${plural(n, 'order')} waiting` : 'Nothing waiting')

/** What an empty Hand out list says: quiet when nothing at all is waiting, and how to widen a filter. */
export function handoutEmpty(f: { grade?: string | null; fulfilment?: ShopFulfilment | null; q?: string | null }): { title: string; description: string; filtered: boolean } {
  const q = f.q?.trim()
  if (q) return { title: `Nothing waiting matches “${q}”`, description: 'Search by a student’s name or an order number.', filtered: true }
  if (f.grade || f.fulfilment) {
    const what = [f.grade ? gradeName(f.grade) : null, f.fulfilment ? (f.fulfilment === 'pickup' ? 'pickup' : 'sent home') : null].filter(Boolean).join(', ')
    return { title: `Nothing waiting for ${what}`, description: 'Everything there has been handed over.', filtered: true }
  }
  return { title: 'All handed over', description: 'Nothing is waiting to be handed over. New orders show here as they come in.', filtered: false }
}

/** The order with the server's answer in place of the one on screen (an answer for an order no longer listed changes nothing). */
export const replaceHandoutOrder = <O extends { orderId: string }>(orders: readonly O[], next: O): O[] =>
  orders.map((o) => (o.orderId === next.orderId ? next : o))

// ─── Swapping a size ─────────────────────────────────────────────────

/** Whether a size can be chosen, and the few words beside it. */
export function swapOptionState(o: SwapOption, currentLabel?: string | null): { disabled: boolean; note: string | null } {
  if (currentLabel && o.label === currentLabel) return { disabled: true, note: currentNote(o) }
  if (!o.samePrice) return { disabled: true, note: 'Different price' }
  if (o.stock === 'out') return { disabled: true, note: 'Sold out' }
  if (o.stock === 'low' && o.left != null) return { disabled: false, note: `${o.left} left` }
  return { disabled: false, note: null }
}

const currentNote = (o: Pick<SwapOption, 'label' | 'optionValues'>): string =>
  (o.optionValues?.length ?? o.label.split(' / ').length) > 1 ? 'Current one' : 'Current size'

/** "Youth M / Navy": a line of a product with two or more options (its label joins their values). */
export const isCombination = (label: string | null | undefined): boolean => Boolean(label && label.includes(' / '))

/** A swap option's values: as sent, else read from its label ("Youth M / Navy"). */
export const swapValues = (o: Pick<SwapOption, 'label' | 'optionValues'>): string[] =>
  Array.isArray(o.optionValues) && o.optionValues.length > 0 ? o.optionValues : o.label.split(' / ')

/**
 * The swap dialog by options (slice 6), for a product with two or more: a
 * row of values per option, in the order they first appear, with the line's
 * own combination to start from. Null for a product with one option or
 * none (the dialog keeps its row of buttons).
 */
export function swapRows(options: readonly SwapOption[], currentLabel: string | null | undefined): { rows: string[][]; current: (string | null)[] } | null {
  const all = options.map(swapValues)
  const width = Math.max(0, ...all.map((v) => v.length))
  if (width < 2 || all.some((v) => v.length !== width)) return null
  const rows = Array.from({ length: width }, (_, i) => [...new Set(all.map((v) => v[i]))])
  const mine = currentLabel ? currentLabel.split(' / ') : []
  const current = rows.map((row, i) => (mine.length === width && row.includes(mine[i]) ? mine[i] : null))
  mine.forEach((value, i) => { if (mine.length === width && rows[i] && !rows[i].includes(value)) rows[i].unshift(value) })
  return { rows, current: mine.length === width ? mine : current }
}

// ─── Date ranges (Totals by item) ────────────────────────────────────

export type RangePreset = 'week' | 'month' | '30days' | 'custom'

export const RANGE_PRESETS: readonly { preset: RangePreset; label: string }[] = [
  { preset: 'week', label: 'This week' },
  { preset: 'month', label: 'This month' },
  { preset: '30days', label: 'Last 30 days' },
  { preset: 'custom', label: 'Two dates' },
]

export const isRangePreset = (value: string | null | undefined): value is RangePreset =>
  RANGE_PRESETS.some((r) => r.preset === value)

/** Today in school time, 'YYYY-MM-DD'. */
export const schoolToday = (now: Date = new Date()): string => parts(now.toISOString(), { year: 'numeric', month: '2-digit', day: '2-digit' })

const toUtc = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const fromUtc = (d: Date): string => d.toISOString().slice(0, 10)

/** 'YYYY-MM-DD' moved by whole days. */
export const addDays = (iso: string, days: number): string => {
  const d = toUtc(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return fromUtc(d)
}

/** The dates a preset covers, ending today: the week from Monday, the month from the 1st, or 30 days. */
export function presetRange(preset: Exclude<RangePreset, 'custom'>, today: string): { from: string; to: string } {
  if (preset === 'week') {
    const weekday = toUtc(today).getUTCDay() // 0 Sunday
    return { from: addDays(today, -((weekday + 6) % 7)), to: today }
  }
  if (preset === 'month') return { from: `${today.slice(0, 8)}01`, to: today }
  return { from: addDays(today, -29), to: today }
}

/** Which preset two dates are, or custom. */
export function matchPreset(from: string, to: string, today: string): RangePreset {
  for (const p of ['week', 'month', '30days'] as const) {
    const r = presetRange(p, today)
    if (r.from === from && r.to === to) return p
  }
  return 'custom'
}

const isDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && fromUtc(toUtc(s)) === s

/** What's wrong with two typed dates, or null. */
export function rangeProblem(from: string, to: string): string | null {
  if (!isDay(from) || !isDay(to)) return 'Choose both dates.'
  if (from > to) return 'The first date is after the second.'
  return null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayLabel = (iso: string, withYear: boolean): string => {
  const [y, m, d] = iso.split('-').map(Number)
  return withYear ? `${MONTHS[m - 1]} ${d}, ${y}` : `${MONTHS[m - 1]} ${d}`
}

/** "Nov 21 to Dec 5", "Dec 1" for one day, with years when they aren't this year. */
export function rangeLabel(from: string, to: string, today: string): string {
  const year = today.slice(0, 4)
  const years = from.slice(0, 4) !== year || to.slice(0, 4) !== year
  if (from === to) return dayLabel(from, years)
  return `${dayLabel(from, years)} to ${dayLabel(to, years)}`
}

/** Totals rows grouped by product, in the server's order: a product's sizes under its name. */
export function groupItemTotals(items: readonly ItemTotal[]): { key: string; name: string; productId: string | null; rows: ItemTotal[] }[] {
  const groups: { key: string; name: string; productId: string | null; rows: ItemTotal[] }[] = []
  for (const item of items) {
    const key = item.productId ?? `name:${item.name}`
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.rows.push(item)
    else groups.push({ key, name: item.name, productId: item.productId, rows: [item] })
  }
  return groups
}

// ─── Packing slips ───────────────────────────────────────────────────

const GRADE_ORDER = ['JK', 'SK']

/** Where a grade sorts: JK, SK, then 1, 2, … 12, then anything else by name, then none. */
export function gradeRank(grade: string | null | undefined): [number, string] {
  const g = (grade ?? '').trim().replace(/^(grade|gr\.?)\s*/i, '')
  if (!g) return [3, '']
  const k = GRADE_ORDER.indexOf(g.toUpperCase())
  if (k >= 0) return [0, String(k)]
  if (/^\d+$/.test(g)) return [1, g.padStart(3, '0')]
  return [2, g.toLowerCase()]
}

/** Grade, then who it's for, then order number (the server sorts the same way). */
export function sortSlips<S extends Pick<PackingSlip, 'grade' | 'forWhom' | 'orderNumber'>>(slips: readonly S[]): S[] {
  return [...slips].sort((a, b) => {
    const [ga, gb] = [gradeRank(a.grade), gradeRank(b.grade)]
    if (ga[0] !== gb[0]) return ga[0] - gb[0]
    if (ga[1] !== gb[1]) return ga[1] < gb[1] ? -1 : 1
    const who = a.forWhom.localeCompare(b.forWhom, 'en', { sensitivity: 'base' })
    return who !== 0 ? who : a.orderNumber - b.orderNumber
  })
}

/**
 * The grade line under who a slip is for ("Grade 5"), or null when there is
 * none or "who it's for" already says it ("Noor Gr 5").
 */
export function slipGrade(slip: Pick<PackingSlip, 'grade' | 'forWhom'>): string | null {
  const g = (slip.grade ?? '').trim()
  if (!g) return null
  const escaped = g.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (new RegExp(`\\b(gr|grade)\\.?\\s*${escaped}\\b`, 'i').test(slip.forWhom)) return null
  return /^\d+$/.test(g) ? `Grade ${g}` : g
}

/** "Paid", or what to collect: "Collect $30.00". */
export function slipPaymentLine(slip: Pick<PackingSlip, 'payment' | 'balanceCents'>): string {
  if (slip.balanceCents > 0) return `Collect ${formatCents(slip.balanceCents)}`
  return ORDER_PAYMENT_LABELS[slip.payment] ?? 'Paid'
}

// ─── File names ──────────────────────────────────────────────────────

const STATUS_FILE: Record<OrderStatus, string> = { new: 'new', ready: 'ready', handed_over: 'handed over', cancelled: 'cancelled' }

/** "Shop orders 2026-12-01.csv", "Shop orders (ready) 2026-12-01.csv". */
export const ordersCsvName = (status: OrderStatus | null, today: string): string =>
  `Shop orders${status ? ` (${STATUS_FILE[status]})` : ''} ${today}.csv`

/** "Shop totals by item 2026-11-01 to 2026-11-30.csv". */
export const itemTotalsCsvName = (from: string, to: string): string =>
  from === to ? `Shop totals by item ${from}.csv` : `Shop totals by item ${from} to ${to}.csv`

/** "Maple Grove Shop QR code.svg", safe as a file name. */
export const qrFileName = (shopName: string): string =>
  `${(shopName || 'Shop').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()} QR code.svg`
