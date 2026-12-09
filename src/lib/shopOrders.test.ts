import { describe, expect, it } from 'vitest'
import type { HandoutOrder, OrderAbilities, PackingSlip, ShopOrderLine, ShopOrderRow, SwapOption } from '@/services/types/shop'
import {
  COUNTER_CHIP,
  DIFFERENT_PRICE,
  HANDOUT_FULFILMENT,
  HANDOUT_PATH,
  NEW_ORDER_PATH,
  NOT_PAID_HANDOUT,
  PAID_REFUSAL,
  PAYMENTS_UNAVAILABLE,
  counterByLine,
  gradeName,
  handoutEmpty,
  handoutGrades,
  handoutLineStudent,
  isCounterOrder,
  isFulfilment,
  orderEmail,
  orderPayHref,
  payLinkWanted,
  receiptLine,
  replaceHandoutOrder,
  sortGrades,
  waitingLine,
  actionLabel,
  addDays,
  allHandedOver,
  applyHandOver,
  bulkReadyMessage,
  cancelBlock,
  cancelledLine,
  cardLabel,
  clampHandedOver,
  fulfilmentLong,
  fulfilmentShort,
  gradeRank,
  groupItemTotals,
  handOverAll,
  handOverBody,
  handedOverProgress,
  handedOverTotals,
  holdLabel,
  isOrderTab,
  isRangePreset,
  itemTotalsCsvName,
  lineHandedOverMeta,
  lineRemaining,
  matchPreset,
  newOrdersLine,
  orderDay,
  orderHref,
  orderPaymentChip,
  orderStatusChip,
  orderTabLabel,
  orderTiles,
  orderTime,
  ordersCsvName,
  panelActions,
  paymentAmountProblem,
  paymentSummary,
  presetRange,
  qrFileName,
  rangeLabel,
  rangeProblem,
  rowSummary,
  schoolToday,
  settlePending,
  shownPayment,
  slipGrade,
  slipPaymentLine,
  slipsHref,
  sortSlips,
  statusAfterHandOver,
  swapOptionState,
  tabStatus,
  withPending,
  isCombination,
  swapRows,
  swapValues,
} from './shopOrders'

const NOW = new Date('2026-12-01T17:00:00Z') // Tuesday, noon in Toronto

const row = (over: Partial<ShopOrderRow> = {}): ShopOrderRow => ({
  orderId: 'o1',
  orderNumber: 1042,
  placedAt: '2026-11-27T15:32:00Z',
  status: 'new',
  payment: 'paid',
  method: 'card',
  fulfilment: 'send_home',
  buyerName: 'Layla Haddad',
  guest: false,
  forWhom: 'Noor Gr 5 · Zayd Gr 2',
  itemsSummary: 'Polo navy · Youth M × 2 · Spirit hoodie · Youth L',
  itemCount: 3,
  handedOverCount: 0,
  totalCents: 8600,
  balanceCents: 0,
  holdUntil: null,
  ...over,
})

const line = (over: Partial<ShopOrderLine> = {}): ShopOrderLine => ({
  lineId: 'l1',
  productId: 'p1',
  variantId: 'v1',
  name: 'Polo shirt, navy',
  sizeLabel: 'Youth M',
  thumbUrl: null,
  quantity: 2,
  unitPriceCents: 2400,
  amountCents: 4800,
  studentId: 's1',
  studentName: 'Noor',
  studentGrade: '5',
  handedOver: 0,
  handedOverAt: null,
  handedOverBy: null,
  canSwap: true,
  ...over,
})

const can = (over: Partial<OrderAbilities> = {}): OrderAbilities => ({
  ready: false,
  backToNew: false,
  handOver: true,
  cancel: false,
  recordPayment: false,
  resendReceived: true,
  resendReady: false,
  ...over,
})

describe('status and payment', () => {
  it('names each status with its chip tone', () => {
    expect(orderStatusChip('new')).toEqual({ label: 'New', tone: 'info' })
    expect(orderStatusChip('ready')).toEqual({ label: 'Ready', tone: 'warn' })
    expect(orderStatusChip('handed_over')).toEqual({ label: 'Handed over', tone: 'good' })
    expect(orderStatusChip('cancelled')).toEqual({ label: 'Cancelled', tone: 'muted' })
  })

  it('names each payment state as the spec does', () => {
    expect(orderPaymentChip('paid')).toEqual({ label: 'Paid', tone: 'good' })
    expect(orderPaymentChip('part_paid')).toEqual({ label: 'Part paid', tone: 'warn' })
    expect(orderPaymentChip('to_pay')).toEqual({ label: 'To pay at the office', tone: 'warn' })
    expect(orderPaymentChip('refunded')).toEqual({ label: 'Refunded', tone: 'muted' })
    expect(orderPaymentChip('part_refunded')).toEqual({ label: 'Part refunded', tone: 'neutral' })
  })

  it('counts new orders for the menu and the Admin Panel', () => {
    expect(newOrdersLine(0)).toBe('No new orders')
    expect(newOrdersLine(1)).toBe('1 new order')
    expect(newOrdersLine(4)).toBe('4 new orders')
  })
})

describe('the list', () => {
  it('has the tabs in order, with their counts', () => {
    const counts = { new: 4, ready: 7, handed_over: 12, cancelled: 1, all: 24 }
    expect(orderTabLabel('new', counts)).toBe('New · 4')
    expect(orderTabLabel('handed_over', counts)).toBe('Handed over · 12')
    expect(orderTabLabel('all', counts)).toBe('All · 24')
    expect(orderTabLabel('ready', null)).toBe('Ready')
    expect(isOrderTab('ready')).toBe(true)
    expect(isOrderTab('archived')).toBe(false)
    expect(tabStatus('all')).toBeNull()
    expect(tabStatus('cancelled')).toBe('cancelled')
  })

  it('writes a row’s summary lines', () => {
    const s = rowSummary(row(), NOW)
    expect(s).toEqual({
      number: '#1042',
      placed: 'Nov 27',
      buyer: 'Layla Haddad',
      forWhom: 'Noor Gr 5 · Zayd Gr 2',
      items: 'Polo navy · Youth M × 2 · Spirit hoodie · Youth L',
      getBy: 'Sent home',
      progress: null,
      hold: null,
      counterBy: null,
    })
    expect(rowSummary(row({ guest: true, buyerName: 'Omar Ali', forWhom: 'Omar Ali, Grade 5', fulfilment: 'pickup' }), NOW)).toMatchObject({ buyer: 'Omar Ali (guest)', getBy: 'Pickup' })
    expect(rowSummary(row({ handedOverCount: 2 }), NOW).progress).toBe('2 of 3 handed over')
    // Once handed over or cancelled, the status says it.
    expect(rowSummary(row({ status: 'handed_over', handedOverCount: 3 }), NOW).progress).toBeNull()
    expect(rowSummary(row({ status: 'cancelled', handedOverCount: 1 }), NOW).progress).toBeNull()
    expect(rowSummary(row({ forWhom: '' }), NOW).forWhom).toBe('—')
  })

  it('says how long an unpaid office order is held', () => {
    const office = row({ method: 'office', payment: 'to_pay', balanceCents: 3000, holdUntil: '2026-12-08T22:00:00Z' })
    expect(rowSummary(office, NOW).hold).toBe('Held until Tue, Dec 8')
    expect(rowSummary({ ...office, status: 'cancelled' }, NOW).hold).toBeNull()
    expect(rowSummary({ ...office, balanceCents: 0, payment: 'paid' }, NOW).hold).toBeNull()
    expect(holdLabel(null)).toBeNull()
  })

  it('writes dates in school time, with the year only when it isn’t this one', () => {
    // 01:30 UTC on Nov 28 is still Nov 27 in Toronto.
    expect(orderDay('2026-11-28T01:30:00Z', NOW)).toBe('Nov 27')
    expect(orderDay('2025-11-27T15:00:00Z', NOW)).toBe('Nov 27, 2025')
    expect(orderTime('2026-11-27T15:32:00Z', NOW)).toBe('Nov 27, 10:32 a.m.')
  })

  it('fills the four tiles', () => {
    const tiles = orderTiles({ newOrders: 4, readyWaiting: 7, toCollectCents: 6200, toCollectOrders: 2, soldThisMonthCents: 148600, soldThisMonthOrders: 41 })
    expect(tiles.map((t) => [t.value, t.label])).toEqual([
      ['4', 'New orders'],
      ['7', 'Ready, waiting to be handed over'],
      ['$62.00', 'To collect at the office · 2 orders'],
      ['$1,486.00', 'Sold this month · 41 orders'],
    ])
    expect(orderTiles({ newOrders: 1, readyWaiting: 0, toCollectCents: 0, toCollectOrders: 1, soldThisMonthCents: 0, soldThisMonthOrders: 1 }).map((t) => t.label)).toEqual([
      'New order', 'Ready, waiting to be handed over', 'To collect at the office · 1 order', 'Sold this month · 1 order',
    ])
  })

  it('says what marking ticked orders ready did', () => {
    expect(bulkReadyMessage({ ready: 3, skipped: 0 })).toBe('3 orders marked ready, families emailed')
    expect(bulkReadyMessage({ ready: 1, skipped: 1 })).toBe('1 order marked ready, families emailed. 1 wasn’t new, so it was left as it was.')
    expect(bulkReadyMessage({ ready: 0, skipped: 2 })).toBe('No orders marked ready. 2 weren’t new, so they were left as they were.')
    expect(bulkReadyMessage({ ready: 2, skipped: 0 }, false)).toBe('2 orders marked ready')
  })

  it('knows where things are', () => {
    expect(orderHref('a b')).toBe('/admin-panel/shop/orders/a%20b')
    expect(slipsHref({ ids: ['o1', 'o2'] })).toBe('/admin-panel/shop/orders/slips?ids=o1,o2')
    expect(slipsHref({ status: 'new' })).toBe('/admin-panel/shop/orders/slips?status=new')
    expect(fulfilmentShort('pickup')).toBe('Pickup')
    expect(fulfilmentLong('send_home')).toBe('Sent home with the student')
  })
})

describe('handed-over maths', () => {
  const lines = [line(), line({ lineId: 'l2', quantity: 1, handedOver: 1, name: 'Spirit hoodie' })]

  it('counts what is handed over and what remains', () => {
    expect(handedOverTotals(lines)).toEqual({ handed: 1, total: 3, remaining: 2 })
    expect(lineRemaining(lines[0])).toBe(2)
    expect(allHandedOver(lines)).toBe(false)
    expect(allHandedOver(handOverAll(lines))).toBe(true)
    expect(allHandedOver([])).toBe(false)
    expect(handedOverProgress(0, 3)).toBeNull()
    expect(handedOverProgress(2, 3)).toBe('2 of 3 handed over')
    expect(handedOverProgress(3, 3)).toBe('All 3 handed over')
    expect(handedOverProgress(1, 1)).toBe('Handed over')
  })

  it('keeps a count between none and the quantity', () => {
    expect(clampHandedOver(5, 2)).toBe(2)
    expect(clampHandedOver(-1, 2)).toBe(0)
    expect(clampHandedOver(Number.NaN, 2)).toBe(0)
    expect(applyHandOver(lines, 'l1', 9)[0].handedOver).toBe(2)
    expect(applyHandOver(lines, 'l1', 1).map((l) => l.handedOver)).toEqual([1, 1])
  })

  it('moves the status the way the server will', () => {
    expect(statusAfterHandOver('new', handOverAll(lines))).toBe('handed_over')
    expect(statusAfterHandOver('ready', lines)).toBe('ready')
    expect(statusAfterHandOver('new', lines)).toBe('new')
    // Taking a tick back from a handed-over order returns it to Ready.
    expect(statusAfterHandOver('handed_over', lines)).toBe('ready')
    expect(statusAfterHandOver('cancelled', handOverAll(lines))).toBe('cancelled')
  })

  it('shows counts on their way, and sends every one still to send', () => {
    expect(withPending(lines, { l1: 1 }).map((l) => l.handedOver)).toEqual([1, 1])
    expect(withPending(lines, { l2: 0, l1: 7 }).map((l) => l.handedOver)).toEqual([2, 0])
    expect(handOverBody({ l1: 2, l2: 0 })).toEqual({ lines: [{ lineId: 'l1', handedOver: 2 }, { lineId: 'l2', handedOver: 0 }] })
    // After an answer, only counts changed since it was sent are left to send.
    expect(settlePending({ l1: 2, l2: 0 }, { l1: 2, l2: 0 })).toEqual({})
    expect(settlePending({ l1: 1, l2: 0 }, { l1: 2 })).toEqual({ l1: 1, l2: 0 })
  })

  it('says when and by whom a line was handed over', () => {
    expect(lineHandedOverMeta(line({ handedOver: 2, handedOverAt: '2026-11-28T19:40:00Z', handedOverBy: 'Ms Torres' }), NOW)).toBe('Nov 28 · Ms Torres')
    expect(lineHandedOverMeta(line({ handedOver: 1, handedOverAt: '2026-11-28T19:40:00Z', handedOverBy: null }), NOW)).toBe('Nov 28')
    expect(lineHandedOverMeta(line({ handedOver: 0, handedOverAt: '2026-11-28T19:40:00Z' }), NOW)).toBeNull()
  })
})

describe('what the order panel offers', () => {
  const lines = [line(), line({ lineId: 'l2', quantity: 1 })]

  it('a New order: Mark ready, with handing over at once beside it', () => {
    const a = panelActions({ status: 'new', can: can({ ready: true, cancel: true }), lines })
    expect(a.primary).toBe('ready')
    expect(a.secondary).toEqual(['handOverRest'])
    expect(a.more).toEqual(['resendReceived', 'cancel'])
    expect(actionLabel('handOverRest', lines)).toBe('Mark all handed over')
  })

  it('a Ready order: Mark the rest handed over, and Back to new', () => {
    const part = applyHandOver(lines, 'l1', 1)
    const a = panelActions({ status: 'ready', can: can({ backToNew: true, resendReady: true }), lines: part })
    expect(a.primary).toBe('handOverRest')
    expect(a.secondary).toEqual(['backToNew'])
    expect(a.more).toEqual(['resendReceived', 'resendReady', 'cancel'])
    expect(actionLabel('handOverRest', part)).toBe('Mark the rest handed over')
  })

  it('an unpaid office order offers Record a payment beside the next step', () => {
    const a = panelActions({ status: 'ready', can: can({ recordPayment: true, cancel: true }), lines })
    expect(a.primary).toBe('handOverRest')
    expect(a.secondary).toEqual(['recordPayment'])
  })

  it('everything handed over: Record a payment becomes the next step when money is owed', () => {
    const done = handOverAll(lines)
    expect(panelActions({ status: 'handed_over', can: can({ recordPayment: true }), lines: done }).primary).toBe('recordPayment')
    expect(panelActions({ status: 'handed_over', can: can(), lines: done })).toEqual({ primary: null, secondary: [], more: ['resendReceived', 'cancel'] })
  })

  it('a cancelled order offers nothing but the emails the server allows', () => {
    expect(panelActions({ status: 'cancelled', can: can({ handOver: false, resendReceived: false }), lines })).toEqual({ primary: null, secondary: [], more: [] })
  })

  it('says why a paid order can’t be cancelled', () => {
    expect(cancelBlock({ status: 'new', can: can({ cancel: true }), amountPaidCents: 0 })).toBeNull()
    expect(cancelBlock({ status: 'new', can: can({ cancel: false }), amountPaidCents: 8600 })).toBe(PAID_REFUSAL)
    expect(cancelBlock({ status: 'cancelled', can: can(), amountPaidCents: 8600 })).toBeNull()
  })

  it('names how a cancelled order ended', () => {
    expect(cancelledLine({ cancelledAt: '2026-11-30T15:00:00Z', cancelReason: 'office' }, NOW)).toBe('Cancelled Nov 30 by the office')
    expect(cancelledLine({ cancelledAt: '2026-11-30T15:00:00Z', cancelReason: 'refunded' }, NOW)).toBe('Refunded and cancelled Nov 30')
    expect(cancelledLine({ cancelledAt: null, cancelReason: 'hold_expired' }, NOW)).toBe('Cancelled: it wasn’t paid for at the office in time')
  })
})

describe('money on the order', () => {
  const base = { status: 'new' as const, totalCents: 8600, balanceCents: 0, amountPaidCents: 8600, amountRefundedCents: 0, card: { brand: 'visa', last4: '4242' } }

  it('writes the payment line', () => {
    expect(cardLabel({ brand: 'visa', last4: '4242' })).toBe('Visa ending 4242')
    expect(cardLabel(null)).toBeNull()
    expect(paymentSummary({ ...base, payment: 'paid' })).toBe('$86.00 · Visa ending 4242')
    expect(paymentSummary({ ...base, payment: 'paid', card: null })).toBe('$86.00 · paid')
    expect(paymentSummary({ ...base, payment: 'to_pay', amountPaidCents: 0, balanceCents: 3000, totalCents: 3000, card: null })).toBe('$30.00 to pay at the office')
    expect(paymentSummary({ ...base, payment: 'part_paid', amountPaidCents: 1000, balanceCents: 2000, totalCents: 3000, card: null })).toBe('$10.00 of $30.00 paid · $20.00 still to pay')
    expect(paymentSummary({ ...base, payment: 'refunded', amountRefundedCents: 8600 })).toBe('$86.00 refunded · Visa ending 4242')
    expect(paymentSummary({ ...base, payment: 'part_refunded', amountRefundedCents: 2400 })).toBe('$86.00 paid · $24.00 refunded')
    // A cancelled order nothing was paid on has nothing left to pay.
    expect(paymentSummary({ ...base, status: 'cancelled', payment: 'to_pay', amountPaidCents: 0, balanceCents: 0, card: null })).toBe('Nothing paid')
  })

  it('shows no payment chip on a cancelled order nothing was paid on', () => {
    expect(shownPayment({ status: 'cancelled', payment: 'to_pay' })).toBeNull()
    expect(shownPayment({ status: 'cancelled', payment: 'refunded' })).toBe('refunded')
    expect(shownPayment({ status: 'new', payment: 'to_pay' })).toBe('to_pay')
  })

  it('checks the amount taken at the counter', () => {
    expect(paymentAmountProblem('30.00', 3000)).toBeNull()
    expect(paymentAmountProblem('10', 3000)).toBeNull()
    expect(paymentAmountProblem('', 3000)).toBe('Enter the amount received.')
    expect(paymentAmountProblem('0', 3000)).toBe('Enter the amount received.')
    expect(paymentAmountProblem('31', 3000)).toBe('That’s more than is still owed. They owe $30.00.')
    expect(paymentAmountProblem('5', 0)).toBe('There is nothing left to pay on this order.')
  })
})

describe('swapping a size', () => {
  const opt = (over: Partial<SwapOption>): SwapOption => ({ variantId: 'v', label: 'Youth L', stock: 'in', left: null, samePrice: true, ...over })

  it('marks the sizes that can’t be chosen, and why', () => {
    expect(swapOptionState(opt({}), 'Youth M')).toEqual({ disabled: false, note: null })
    expect(swapOptionState(opt({ stock: 'low', left: 2 }), 'Youth M')).toEqual({ disabled: false, note: '2 left' })
    expect(swapOptionState(opt({ stock: 'out' }), 'Youth M')).toEqual({ disabled: true, note: 'Sold out' })
    expect(swapOptionState(opt({ samePrice: false }), 'Youth M')).toEqual({ disabled: true, note: 'Different price' })
    expect(swapOptionState(opt({ label: 'Youth M' }), 'Youth M')).toEqual({ disabled: true, note: 'Current size' })
    expect(swapOptionState(opt({ label: 'M / Navy', optionValues: ['M', 'Navy'] }), 'M / Navy')).toEqual({ disabled: true, note: 'Current one' })
    expect(DIFFERENT_PRICE).toBe('That size has a different price. Refund this one and place a new order.')
  })
})

describe('swapping by options (slice 6)', () => {
  const opt = (label: string, over: Partial<SwapOption> = {}): SwapOption => ({ variantId: label, label, stock: 'in', left: null, samePrice: true, ...over })

  it('reads a combination’s values, as sent or from its label', () => {
    expect(swapValues(opt('M / Navy', { optionValues: ['M', 'Navy'] }))).toEqual(['M', 'Navy'])
    expect(swapValues(opt('M / Navy'))).toEqual(['M', 'Navy'])
    expect(isCombination('M / Navy')).toBe(true)
    expect(isCombination('Youth M')).toBe(false)
    expect(isCombination(null)).toBe(false)
  })

  it('makes a row per option, starting from the line’s own combination', () => {
    const options = [opt('S / Navy'), opt('S / White'), opt('M / Navy'), opt('L / White')]
    expect(swapRows(options, 'M / White')).toEqual({ rows: [['S', 'M', 'L'], ['Navy', 'White']], current: ['M', 'White'] })
    // Its own value missing from the others still shows, so it can be seen chosen.
    expect(swapRows([opt('S / Navy'), opt('M / Navy')], 'XL / Red')).toEqual({ rows: [['XL', 'S', 'M'], ['Red', 'Navy']], current: ['XL', 'Red'] })
  })

  it('keeps the row of buttons for one option', () => {
    expect(swapRows([opt('Youth S'), opt('Youth L')], 'Youth M')).toBeNull()
    expect(swapRows([], null)).toBeNull()
  })
})

describe('date ranges', () => {
  it('knows today in school time', () => {
    expect(schoolToday(new Date('2026-12-02T03:00:00Z'))).toBe('2026-12-01')
    expect(schoolToday(NOW)).toBe('2026-12-01')
  })

  it('works out each preset, ending today', () => {
    // 2026-12-01 is a Tuesday.
    expect(presetRange('week', '2026-12-01')).toEqual({ from: '2026-11-30', to: '2026-12-01' })
    expect(presetRange('week', '2026-12-06')).toEqual({ from: '2026-11-30', to: '2026-12-06' }) // Sunday
    expect(presetRange('week', '2026-11-30')).toEqual({ from: '2026-11-30', to: '2026-11-30' }) // Monday
    expect(presetRange('month', '2026-12-01')).toEqual({ from: '2026-12-01', to: '2026-12-01' })
    expect(presetRange('month', '2026-11-30')).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(presetRange('30days', '2026-12-01')).toEqual({ from: '2026-11-02', to: '2026-12-01' })
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(matchPreset('2026-11-02', '2026-12-01', '2026-12-01')).toBe('30days')
    expect(matchPreset('2026-11-03', '2026-12-01', '2026-12-01')).toBe('custom')
    expect(isRangePreset('month')).toBe(true)
    expect(isRangePreset('year')).toBe(false)
  })

  it('checks two typed dates and names the range', () => {
    expect(rangeProblem('2026-11-01', '2026-11-30')).toBeNull()
    expect(rangeProblem('2026-12-01', '2026-11-30')).toBe('The first date is after the second.')
    expect(rangeProblem('', '2026-11-30')).toBe('Choose both dates.')
    expect(rangeProblem('2026-02-30', '2026-03-01')).toBe('Choose both dates.')
    expect(rangeLabel('2026-11-21', '2026-12-05', '2026-12-01')).toBe('Nov 21 to Dec 5')
    expect(rangeLabel('2026-12-01', '2026-12-01', '2026-12-01')).toBe('Dec 1')
    expect(rangeLabel('2025-12-20', '2026-01-05', '2026-12-01')).toBe('Dec 20, 2025 to Jan 5, 2026')
  })

  it('groups the totals by product, keeping the server’s order', () => {
    const t = (productId: string | null, name: string, sizeLabel: string | null) => ({ productId, variantId: `${productId}-${sizeLabel}`, name, sizeLabel, ordered: 1, handedOver: 0, toHandOver: 1, amountCents: 100 })
    const groups = groupItemTotals([t('p1', 'Polo', 'Youth S'), t('p1', 'Polo', 'Youth M'), t('p2', 'Hoodie', 'Youth L'), t(null, 'Old cap', null)])
    expect(groups.map((g) => [g.name, g.rows.length])).toEqual([['Polo', 2], ['Hoodie', 1], ['Old cap', 1]])
  })
})

describe('packing slips', () => {
  const slip = (orderNumber: number, grade: string | null, forWhom: string): PackingSlip => ({
    orderId: `o${orderNumber}`, orderNumber, placedAt: '2026-11-27T15:32:00Z', buyerName: 'A parent', forWhom, grade,
    fulfilment: 'pickup', payment: 'paid', balanceCents: 0, note: null, lines: [],
  })

  it('sorts by grade (JK, SK, then 1 to 12), then student, then order number', () => {
    const sorted = sortSlips([slip(5, '10', 'Ali'), slip(4, '2', 'Zayd'), slip(3, null, 'Omar'), slip(9, '2', 'Aisha'), slip(1, 'SK', 'Mira'), slip(2, 'JK', 'Lina'), slip(8, '2', 'aisha')])
    expect(sorted.map((s) => s.orderNumber)).toEqual([2, 1, 8, 9, 4, 5, 3])
    expect(gradeRank('Grade 5')).toEqual(gradeRank('5'))
    expect(gradeRank('Gr 5')).toEqual(gradeRank('5'))
  })

  it('adds the grade only when who it’s for doesn’t already say it', () => {
    expect(slipGrade({ grade: '5', forWhom: 'Noor Haddad' })).toBe('Grade 5')
    expect(slipGrade({ grade: '5', forWhom: 'Noor Gr 5 · Zayd Gr 2' })).toBeNull()
    expect(slipGrade({ grade: '5', forWhom: 'Omar Ali, Grade 5' })).toBeNull()
    expect(slipGrade({ grade: '5', forWhom: 'Noor Gr 15' })).toBe('Grade 5')
    expect(slipGrade({ grade: 'SK', forWhom: 'Mira Chen' })).toBe('SK')
    expect(slipGrade({ grade: null, forWhom: 'Mira Chen' })).toBeNull()
  })

  it('says paid, or what to collect', () => {
    expect(slipPaymentLine({ payment: 'paid', balanceCents: 0 })).toBe('Paid')
    expect(slipPaymentLine({ payment: 'to_pay', balanceCents: 3000 })).toBe('Collect $30.00')
    expect(slipPaymentLine({ payment: 'part_paid', balanceCents: 1200 })).toBe('Collect $12.00')
  })
})

describe('file names', () => {
  it('names the CSVs and the QR code', () => {
    expect(ordersCsvName(null, '2026-12-01')).toBe('Shop orders 2026-12-01.csv')
    expect(ordersCsvName('handed_over', '2026-12-01')).toBe('Shop orders (handed over) 2026-12-01.csv')
    expect(itemTotalsCsvName('2026-11-01', '2026-11-30')).toBe('Shop totals by item 2026-11-01 to 2026-11-30.csv')
    expect(itemTotalsCsvName('2026-12-01', '2026-12-01')).toBe('Shop totals by item 2026-12-01.csv')
    expect(qrFileName('Maple Grove Shop')).toBe('Maple Grove Shop QR code.svg')
    expect(qrFileName('A/B: "Shop"')).toBe('A B Shop QR code.svg')
  })
})

// ─── Slice 5 ─────────────────────────────────────────────────────────

describe('counter orders', () => {
  it('has its paths, the counter’s static one never read as an order', () => {
    expect(NEW_ORDER_PATH).toBe('/admin-panel/shop/orders/new')
    expect(HANDOUT_PATH).toBe('/admin-panel/shop/hand-out')
    expect(orderPayHref('o 1')).toBe('/admin-panel/shop/orders/o%201?pay=1')
  })

  it('says a counter order is one, and who made it', () => {
    const counter = row({ channel: 'counter', placedBy: 'Sara Ahmed', guest: true })
    expect(isCounterOrder(counter)).toBe(true)
    expect(counterByLine(counter)).toBe('by Sara Ahmed')
    expect(counterByLine({ channel: 'counter', placedBy: null })).toBe('')
    expect(counterByLine(row())).toBeNull()
    expect(counterByLine(row({ channel: 'online' }))).toBeNull()
    expect(COUNTER_CHIP).toBe('Counter')
  })

  it('puts the counter in the row summary, and never calls its buyer a guest', () => {
    const s = rowSummary(row({ channel: 'counter', placedBy: 'Sara Ahmed', guest: true, buyerName: 'Omar Ali' }), NOW)
    expect(s.counterBy).toBe('by Sara Ahmed')
    expect(s.buyer).toBe('Omar Ali')
    expect(rowSummary(row({ guest: true, buyerName: 'Omar Ali' }), NOW).buyer).toBe('Omar Ali (guest)')
  })

  it('knows an order without an email', () => {
    expect(orderEmail({ buyerEmail: 'layla@example.com' })).toBe('layla@example.com')
    expect(orderEmail({ buyerEmail: '' })).toBeNull()
    expect(orderEmail({ buyerEmail: null })).toBeNull()
    expect(receiptLine({ buyerEmail: 'layla@example.com' })).toBe('A receipt is emailed to layla@example.com.')
    expect(receiptLine({ buyerEmail: null })).toBe('There’s no email on this order, so no receipt is sent.')
  })

  it('asks for the pay link only while something is owed', () => {
    expect(payLinkWanted({ status: 'new', balanceCents: 3000 })).toBe(true)
    expect(payLinkWanted({ status: 'handed_over', balanceCents: 1100 })).toBe(true)
    expect(payLinkWanted({ status: 'new', balanceCents: 0 })).toBe(false)
    expect(payLinkWanted({ status: 'cancelled', balanceCents: 3000 })).toBe(false)
    // The server says when cards can't be taken: no link is asked for. Saying nothing means ask.
    expect(payLinkWanted({ status: 'new', balanceCents: 3000, can: { payByCard: false } })).toBe(false)
    expect(payLinkWanted({ status: 'new', balanceCents: 3000, can: { payByCard: true } })).toBe(true)
    expect(payLinkWanted({ status: 'new', balanceCents: 3000, can: {} })).toBe(true)
    expect(PAYMENTS_UNAVAILABLE).toBe('Your school isn’t taking card payments right now.')
  })
})

const handout = (over: Partial<HandoutOrder> = {}): HandoutOrder => ({
  orderId: 'o1',
  orderNumber: 1042,
  placedAt: '2026-11-27T15:32:00Z',
  status: 'new',
  fulfilment: 'pickup',
  forWhom: 'Noor Haddad',
  grades: ['5'],
  paid: true,
  itemCount: 2,
  handedOverCount: 0,
  lines: [
    { lineId: 'l1', name: 'Polo shirt, navy', sizeLabel: 'Youth M', thumbUrl: null, quantity: 1, handedOver: 0, studentName: 'Noor', studentGrade: '5' },
    { lineId: 'l2', name: 'Spirit hoodie', sizeLabel: 'Youth L', thumbUrl: null, quantity: 1, handedOver: 0, studentName: 'Noor', studentGrade: '5' },
  ],
  ...over,
})

describe('hand out', () => {
  it('says an unpaid order in the spec’s words', () => {
    expect(NOT_PAID_HANDOUT).toBe('Not paid yet. The office takes payment.')
  })

  it('offers pickup and sent home, and reads them from the URL', () => {
    expect(HANDOUT_FULFILMENT.map((f) => f.label)).toEqual(['All', 'Pickup', 'Sent home'])
    expect(isFulfilment('pickup')).toBe(true)
    expect(isFulfilment('send_home')).toBe(true)
    expect(isFulfilment('ship')).toBe(false)
    expect(isFulfilment(null)).toBe(false)
  })

  it('names and sorts the grades in school order, once each', () => {
    expect(gradeName('5')).toBe('Grade 5')
    expect(gradeName('SK')).toBe('SK')
    expect(gradeName(null)).toBe('')
    expect(sortGrades(['5', 'SK', '12', 'JK', '2', '5', null, '', 'Staff'])).toEqual(['JK', 'SK', '2', '5', '12', 'Staff'])
    expect(handoutGrades(handout({ grades: ['5', '2'] }))).toBe('Grade 2 · Grade 5')
    expect(handoutGrades(handout({ grades: [] }))).toBe('')
  })

  it('names a line’s student only when the order is for more than one', () => {
    const one = handout()
    expect(handoutLineStudent(one, one.lines[0])).toBeNull()
    const two = handout({ lines: [one.lines[0], { ...one.lines[1], studentName: 'Zayd', studentGrade: '2' }] })
    expect(handoutLineStudent(two, two.lines[1])).toBe('Zayd')
  })

  it('counts what is waiting and says why the list is empty', () => {
    expect(waitingLine(0)).toBe('Nothing waiting')
    expect(waitingLine(1)).toBe('1 order waiting')
    expect(waitingLine(12)).toBe('12 orders waiting')
    expect(handoutEmpty({})).toMatchObject({ title: 'All handed over', filtered: false })
    expect(handoutEmpty({ grade: '5' })).toMatchObject({ title: 'Nothing waiting for Grade 5', filtered: true })
    expect(handoutEmpty({ grade: 'SK', fulfilment: 'send_home' }).title).toBe('Nothing waiting for SK, sent home')
    expect(handoutEmpty({ q: ' noor ' })).toMatchObject({ title: 'Nothing waiting matches “noor”', filtered: true })
  })

  it('puts the server’s answer in place of the order on screen', () => {
    const a = handout()
    const b = handout({ orderId: 'o2', orderNumber: 1043 })
    const answered = { ...a, handedOverCount: 2, status: 'handed_over' as const }
    expect(replaceHandoutOrder([a, b], answered)).toEqual([answered, b])
    expect(replaceHandoutOrder([b], answered)).toEqual([b])
  })

  it('works the hand-out counts with the office’s maths', () => {
    const o = handout()
    const lines = withPending(o.lines, { l1: 1 })
    expect(statusAfterHandOver(o.status, lines)).toBe('new')
    expect(statusAfterHandOver(o.status, withPending(o.lines, { l1: 1, l2: 1 }))).toBe('handed_over')
    expect(handOverBody({ l1: 1, l2: 1 })).toEqual({ lines: [{ lineId: 'l1', handedOver: 1 }, { lineId: 'l2', handedOver: 1 }] })
  })
})
