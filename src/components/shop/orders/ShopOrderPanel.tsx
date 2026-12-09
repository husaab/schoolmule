'use client'

// Shop → Orders → one order (mockup 6), where the office spends its day:
// who ordered (email and phone as links), status and payment, each line with
// a tick box (a stepper for more than one) to hand it over, Swap size, the
// totals, the details (how they get it, the payment with Open payment for
// Finance, the family's note, the office note that saves when you leave it),
// the history, and the actions: one main button (a New order's is Mark ready,
// a Ready one's is Mark the rest handed over), the next likely ones beside
// it, and the rare ones (emailing again, cancelling) under More.
//
// Every change answers with the whole order, which replaces the one on
// screen; the page is never blanked to reload. A tick shows at once and is
// sent in the background, one request at a time per order, so fast taps on
// several items all land.
//
// Slice 5: a counter order says so ("Counter", by whom). While something is
// owed, "Pay by card on their phone" offers the order page's QR code and
// link; an order just made at the counter for it (?pay=1) puts that first
// and reads the order again every few seconds until it's paid.
//
// Slice 7: a bundle is its own row (its price, "2 of 3 handed over") with
// its items indented under it; the ticks and Swap are on the items, and the
// counts that decide where the order stands leave the bundle's row out.
//
// Slice 8: a line that had something off shows its price before crossed out
// and why; the totals have Items and a Discounts line; the code used is in
// the details as a chip that copies it; a staff member's own order has a
// Staff chip, and "Staff" where it would name a student.

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeftIcon,
  ArrowUturnLeftIcon,
  ArrowsRightLeftIcon,
  BanknotesIcon,
  CheckCircleIcon,
  EnvelopeIcon,
  HomeIcon,
  InboxStackIcon,
  PhoneIcon,
  PrinterIcon,
  TruckIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline'
import KebabMenu, { type KebabItem } from '@/components/classes/shared/KebabMenu'
import { Button } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import ChargeDetailModal from '@/components/payments/ChargeDetailModal'
import { useRememberedHref } from '@/hooks/useFilterParams'
import { useStudentProfile } from '@/hooks/useStudentProfile'
import { formatCents } from '@/lib/paymentField'
import { gradeLabel } from '@/lib/paymentRequests'
import { taxBreakdown } from '@/lib/paymentTax'
import { can } from '@/lib/permissions'
import {
  isCombination,
  COUNTER_CHIP,
  OFFICE_NOTE_MAX,
  ORDERS_PATH,
  PAY_WATCH_EVERY_MS,
  PAY_WATCH_FOR_MS,
  actionLabel,
  cancelledLine,
  counterByLine,
  isCounterOrder,
  orderEmail,
  payLinkWanted,
  fulfilmentLong,
  handOverBody,
  handedOverProgress,
  handedOverTotals,
  holdLabel,
  lineHandedOverMeta,
  orderTime,
  panelActions,
  paymentSummary,
  productEditorHref,
  settlePending,
  slipsHref,
  statusAfterHandOver,
  withPending,
  type OrderAction,
  type PendingHandOver,
} from '@/lib/shopOrders'
import { countedLines, groupLines, isBundleLine, isPartLine, partsDone, partsProgress, withBundleCounts } from '@/lib/shopBundles'
import { DISCOUNTS_PATH, STAFF_CHIP, discountView, reasonsFromLines } from '@/lib/shopDiscounts'
import { isApiError } from '@/services/apiClient'
import {
  getShopOrder,
  markShopOrderReady,
  moveShopOrderBackToNew,
  resendShopOrderEmail,
  saveShopOrderNote,
  setShopOrderHandedOver,
} from '@/services/shopOrdersService'
import type { ShopOrderDetail, ShopOrderLine } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useShopOrdersStore } from '@/store/useShopOrdersStore'
import { useUserStore } from '@/store/useUserStore'
import { CopyButton, CopyChip, ViewLink, absoluteUrl } from '../CopyLink'
import { BundleChip, Chip, ProductThumb, ShopPage, StaffChip, shopCard } from '../shopUi'
import { DiscountRows } from '../storefront/storefrontUi'
import { LineOffNote, LinePrice } from '../storefront/discountParts'
import { CancelOrderModal, RecordPaymentModal, SwapSizeModal } from './OrderModals'
import { HandOverControl, HeaderLink, OrderPaymentChip, OrderStatusChip, Placeholder } from './ordersUi'
import PayByPhone from './PayByPhone'

const ACTION_ICONS: Partial<Record<OrderAction, React.ComponentType<React.SVGProps<SVGSVGElement>>>> = {
  ready: CheckCircleIcon,
  handOverRest: CheckCircleIcon,
  backToNew: ArrowUturnLeftIcon,
  recordPayment: BanknotesIcon,
}

const DONE: Record<'ready' | 'readySilent' | 'backToNew' | 'handOverRest', string> = {
  ready: 'Marked ready. The family was emailed.',
  readySilent: 'Marked ready',
  backToNew: 'Back to new',
  handOverRest: 'Everything is handed over',
}

type Dialog = null | { kind: 'swap'; line: ShopOrderLine } | { kind: 'payment' } | { kind: 'cancel' } | { kind: 'charge' }

export default function ShopOrderPanel({ orderId, payFirst = false }: { orderId: string; payFirst?: boolean }) {
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  const refreshCount = useShopOrdersStore((s) => s.load)
  const ready = !!user.id && can(user, 'shop')
  const canFinance = can(user, 'finance')
  const canStudents = can(user, 'students')
  const profile = useStudentProfile()
  const backHref = useRememberedHref(ORDERS_PATH)

  const [order, setOrder] = useState<ShopOrderDetail | null>(null)
  const [loadError, setLoadError] = useState<{ message: string; notFound: boolean } | null>(null)
  const [tick, setTick] = useState(0)
  const [loadedTick, setLoadedTick] = useState(0)
  // What was owed when it was last read, to say so the moment a family pays on their phone.
  const owed = useRef<number | null>(null)
  const [busy, setBusy] = useState<OrderAction | null>(null)
  const [notifyReady, setNotifyReady] = useState(true)
  const [dialog, setDialog] = useState<Dialog>(null)

  // Hand-over counts set on screen and not yet answered (see flush below).
  const [pending, setPending] = useState<PendingHandOver>({})
  const pendingRef = useRef<PendingHandOver>({})
  const sending = useRef(false)

  // The office note while it's being edited; null shows the saved one.
  const [noteDraft, setNoteDraft] = useState<string | null>(null)
  const [noteState, setNoteState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  useEffect(() => {
    if (!ready) return
    let live = true
    getShopOrder(orderId)
      .then((res) => {
        if (!live) return
        if (owed.current !== null && owed.current > 0 && res.data.balanceCents <= 0 && res.data.status !== 'cancelled') {
          notify(`Paid. Order #${res.data.orderNumber} is paid.`, 'success')
        }
        owed.current = res.data.balanceCents
        setOrder(res.data)
        setLoadError(null)
        setLoadedTick(tick)
      })
      .catch((err) => {
        if (!live) return
        setLoadError({ message: errorMessage(err, 'Could not load this order'), notFound: isApiError(err) && err.status === 404 })
      })
    return () => { live = false }
  }, [ready, orderId, tick, notify])

  /** Fetch it again in the background (after a refusal, or a change made elsewhere). */
  const refresh = () => setTick((t) => t + 1)

  // What is owed on the order on screen, whichever answer put it there.
  useEffect(() => { owed.current = order ? order.balanceCents : null }, [order])

  // Just made at the counter for "card on their phone": read it again every few seconds until it's paid (for a while).
  const watching = payFirst && Boolean(order && payLinkWanted(order))
  useEffect(() => {
    if (!watching) return
    const until = Date.now() + PAY_WATCH_FOR_MS
    const timer = setInterval(() => {
      if (Date.now() > until || document.visibilityState === 'hidden') return
      setTick((t) => t + 1)
    }, PAY_WATCH_EVERY_MS)
    return () => clearInterval(timer)
  }, [watching])

  // ── Handing over: one request at a time, carrying every count still to send ──
  const flush = async () => {
    if (sending.current) return
    const sent = pendingRef.current
    if (Object.keys(sent).length === 0) return
    sending.current = true
    try {
      const res = await setShopOrderHandedOver(orderId, handOverBody(sent))
      setOrder(res.data)
      // A New order handed over in full leaves the New count.
      if (res.data.status === 'handed_over') void refreshCount(true)
    } catch (err) {
      notify(errorMessage(err, 'That didn’t save. Try again.'), 'error')
      refresh()
    } finally {
      pendingRef.current = settlePending(pendingRef.current, sent)
      setPending(pendingRef.current)
      sending.current = false
    }
    if (Object.keys(pendingRef.current).length > 0) void flush()
  }

  const handOver = (lineId: string, handedOver: number) => {
    pendingRef.current = { ...pendingRef.current, [lineId]: handedOver }
    setPending(pendingRef.current)
    void flush()
  }

  // ── The buttons ──
  const run = async (action: OrderAction, call: () => Promise<{ data: ShopOrderDetail }>, done: string) => {
    if (busy) return
    setBusy(action)
    try {
      const res = await call()
      setOrder(res.data)
      notify(done, 'success')
      void refreshCount(true)
    } catch (err) {
      notify(errorMessage(err, 'That didn’t work'), 'error')
      if (isApiError(err) && err.status === 409) refresh()
    } finally {
      setBusy(null)
    }
  }

  const resend = async (kind: 'received' | 'ready') => {
    if (busy || !order) return
    const action: OrderAction = kind === 'ready' ? 'resendReady' : 'resendReceived'
    setBusy(action)
    try {
      await resendShopOrderEmail(order.orderId, kind)
      notify(orderEmail(order) ? `Sent to ${orderEmail(order)}` : 'Sent', 'success')
      refresh()
    } catch (err) {
      notify(errorMessage(err, 'Could not send the email'), 'error')
    } finally {
      setBusy(null)
    }
  }

  const doAction = (action: OrderAction) => {
    if (!order) return
    switch (action) {
      case 'ready': {
        // An order with no email has nobody to tell, whatever the tick says.
        const tell = notifyReady && Boolean(orderEmail(order))
        return void run('ready', () => markShopOrderReady(order.orderId, tell), tell ? DONE.ready : DONE.readySilent)
      }
      case 'backToNew':
        return void run('backToNew', () => moveShopOrderBackToNew(order.orderId), DONE.backToNew)
      case 'handOverRest':
        return void run('handOverRest', () => setShopOrderHandedOver(order.orderId, { all: true }), DONE.handOverRest)
      case 'recordPayment':
        return setDialog({ kind: 'payment' })
      case 'resendReceived':
        return void resend('received')
      case 'resendReady':
        return void resend('ready')
      case 'cancel':
        return setDialog({ kind: 'cancel' })
    }
  }

  const saveNote = async () => {
    if (!order || noteDraft === null) return
    const text = noteDraft.trim()
    if (text === (order.officeNote ?? '').trim()) {
      setNoteDraft(null)
      return
    }
    const sent = noteDraft
    setNoteState('saving')
    try {
      const res = await saveShopOrderNote(order.orderId, text)
      setOrder(res.data)
      setNoteDraft((d) => (d === sent ? null : d))
      setNoteState('saved')
    } catch (err) {
      setNoteState('error')
      notify(errorMessage(err, 'The note didn’t save. Your words are still there; try again.'), 'error')
    }
  }

  const header = (
    <Link href={backHref} className="-mb-2 inline-flex items-center gap-1.5 self-start rounded text-sm font-medium text-cyan-700 hover:text-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
      <ArrowLeftIcon className="h-4 w-4" /> Orders
    </Link>
  )

  if (!order) {
    return (
      <ShopPage width="max-w-5xl">
        {header}
        {loadError ? (
          <div className={`${shopCard} p-8 text-center`}>
            <InboxStackIcon className="mx-auto h-10 w-10 text-slate-300" />
            <h1 className="mt-2 text-lg font-semibold text-slate-900">{loadError.notFound ? 'Order not found' : 'This order didn’t load'}</h1>
            <p role="alert" className="mt-1 text-sm text-slate-500">
              {loadError.notFound ? 'It may belong to another school, or be a card order that hasn’t been paid yet.' : loadError.message}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {!loadError.notFound && <Button variant="secondary" onClick={refresh}>Try again</Button>}
              <HeaderLink href={backHref} icon={ArrowLeftIcon}>All orders</HeaderLink>
            </div>
          </div>
        ) : (
          <div className={`${shopCard} space-y-5 p-6`} aria-busy="true" aria-label="Loading the order">
            <div className="flex justify-between gap-4"><div className="space-y-2"><Placeholder className="h-6 w-40" /><Placeholder className="h-3.5 w-72 max-w-full" /></div><Placeholder className="h-6 w-28 rounded-full" /></div>
            {[0, 1].map((i) => (
              <div key={i} className="flex items-center gap-4"><Placeholder className="h-6 w-6" /><Placeholder className="h-11 w-11 rounded-xl" /><div className="flex-1 space-y-1.5"><Placeholder className="h-4 w-48" /><Placeholder className="h-3 w-24" /></div><Placeholder className="h-4 w-16" /></div>
            ))}
            <div className="grid gap-4 md:grid-cols-2"><Placeholder className="h-28" /><Placeholder className="h-28" /></div>
          </div>
        )}
      </ShopPage>
    )
  }

  // ── What's on screen ──
  // A tick on a bundle's item shows on the bundle's row at once; only items and a bundle's items count.
  const lines = withBundleCounts(withPending(order.lines, pending))
  const counted = countedLines(lines)
  const groups = groupLines(lines)
  const handing = Object.keys(pending).length > 0
  const status = handing ? statusAfterHandOver(order.status, counted) : order.status
  const totals = handedOverTotals(counted)
  const progress = status !== 'cancelled' && status !== 'handed_over' ? handedOverProgress(totals.handed, totals.total) : null
  const actions = panelActions({ status: order.status, can: order.can, lines: counted })
  const cancelled = order.status === 'cancelled'
  const canHandOver = order.can.handOver && !cancelled
  const tax = taxBreakdown(order.totalCents, order.taxSummary)
  // What came off, and why: the server's reasons; from an older answer, the lines' own (a bundle's items
  // carry none), listed only when each line has one: "Sibling 10% + WELCOME10" can't be split.
  const lineReasons = reasonsFromLines(order.lines.filter((l) => !isPartLine(l)))
  const reasons = order.discounts ?? (lineReasons.every((r) => !r.label.includes(' + ')) ? lineReasons : [])
  const off = discountView({ subtotalCents: tax.subtotalCents, discountCents: order.discountCents ?? lineReasons.reduce((sum, r) => sum + r.cents, 0), discounts: reasons })
  const anyBusy = busy !== null

  const moreItems: KebabItem[] = actions.more.map((a, i) => ({
    key: a,
    label: actionLabel(a, counted),
    icon: a === 'cancel' ? XCircleIcon : EnvelopeIcon,
    tone: a === 'cancel' ? ('danger' as const) : ('default' as const),
    separatorBefore: a === 'cancel' && i > 0,
    onSelect: () => doAction(a),
  }))

  // A guest's student, or the person a counter order was typed in for.
  const typedFor = order.guest || isCounterOrder(order)
  const forCell = (l: ShopOrderLine) => {
    const name = l.studentName ?? (typedFor ? order.studentName : null)
    const grade = l.studentName ? l.studentGrade : typedFor ? order.studentGrade : null
    // A staff member's own order says Staff where a student's name would be.
    if (!name && order.staffOrder) return <span className="text-sm font-medium text-teal-800">{STAFF_CHIP}</span>
    if (!name) return <span className="text-slate-400">—</span>
    const gradeText = grade ? gradeLabel(grade) : ''
    return (
      <span className="text-slate-700">
        {l.studentId && canStudents ? (
          <button type="button" onClick={() => profile.open(l.studentId as string)} className="cursor-pointer font-medium text-slate-900 underline decoration-slate-300 underline-offset-2 hover:text-cyan-700 hover:decoration-cyan-400">
            {name}
          </button>
        ) : (
          <span className="font-medium text-slate-900">{name}</span>
        )}
        {gradeText && <span className="text-slate-500"> · {gradeText}</span>}
      </span>
    )
  }

  // A bundle without a photo of its own shows its first item's.
  const itemCell = (l: ShopOrderLine, parts: ShopOrderLine[] = []) => (
    <div className="flex min-w-0 items-center gap-3">
      <ProductThumb url={l.thumbUrl ?? parts.find((p) => p.thumbUrl)?.thumbUrl} size={isPartLine(l) ? 'sm' : 'md'} />
      <div className="min-w-0">
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {l.productId ? (
            <Link href={productEditorHref(l.productId)} className="line-clamp-2 break-words font-medium text-slate-900 hover:text-cyan-700">{l.name}</Link>
          ) : (
            <span className="line-clamp-2 break-words font-medium text-slate-900">{l.name}</span>
          )}
          {isBundleLine(l) && <BundleChip />}
        </span>
        {l.sizeLabel && <p className="text-xs text-slate-500">{l.sizeLabel}</p>}
        {!isPartLine(l) && <LineOffNote line={l} />}
      </div>
    </div>
  )

  // A bundle's row: how much of it is handed over (its items are ticked under it).
  const bundleHandCell = (parts: ShopOrderLine[]) => {
    const text = partsProgress(parts)
    if (partsDone(parts)) return <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircleIcon className="h-4 w-4" aria-hidden="true" />{text}</span>
    return <span className={`text-xs ${text ? 'font-medium text-teal-700' : 'text-slate-500'}`}>{text ?? (cancelled ? '—' : 'Tick its items below')}</span>
  }

  const handCell = (l: ShopOrderLine) => {
    const meta = lineHandedOverMeta(l)
    // A cancelled order has nothing left to hand over: only say what already was.
    if (cancelled) return l.handedOver > 0 ? <span className="text-xs text-slate-500">{l.handedOver} of {l.quantity} handed over{meta ? ` · ${meta}` : ''}</span> : <span className="text-slate-300" aria-hidden="true">—</span>
    return (
      <div className="flex flex-col items-start gap-0.5">
        <HandOverControl
          name={[l.name, l.sizeLabel].filter(Boolean).join(', ')}
          quantity={l.quantity}
          handedOver={l.handedOver}
          disabled={!canHandOver || anyBusy}
          saving={l.lineId in pending}
          onChange={(n) => handOver(l.lineId, n)}
        />
        {meta && !(l.lineId in pending) && <span className="text-[11px] text-slate-500">{meta}</span>}
      </div>
    )
  }

  const swapButton = (l: ShopOrderLine) =>
    l.canSwap && !cancelled ? (
      <button
        type="button"
        onClick={() => setDialog({ kind: 'swap', line: l })}
        disabled={anyBusy || handing}
        className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2 text-sm font-medium text-cyan-700 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:py-1"
      >
        <ArrowsRightLeftIcon className="h-4 w-4" aria-hidden="true" />
        {isCombination(l.sizeLabel) ? 'Swap' : 'Swap size'}<span className="sr-only">: {l.name}</span>
      </button>
    ) : null

  const actionButton = (a: OrderAction, primary: boolean) => {
    const Icon = ACTION_ICONS[a]
    return (
      <Button
        key={a}
        variant={primary ? 'primary' : 'secondary'}
        onClick={() => doAction(a)}
        loading={busy === a}
        disabled={anyBusy || (handing && (a === 'handOverRest' || a === 'ready' || a === 'backToNew'))}
        className="min-h-11 w-full md:w-auto"
      >
        {Icon && busy !== a && <Icon className="h-4 w-4" aria-hidden="true" />}
        {actionLabel(a, counted)}
      </Button>
    )
  }

  const heldUntil = order.payment === 'to_pay' || order.payment === 'part_paid' ? holdLabel(order.holdUntil) : null
  const email = orderEmail(order)
  const counterBy = counterByLine(order)
  const payBlock = payLinkWanted(order) ? (
    <PayByPhone
      key={order.orderId}
      orderId={order.orderId}
      orderNumber={order.orderNumber}
      balanceCents={order.balanceCents}
      email={email}
      front={payFirst}
      checking={loadedTick !== tick}
      sending={busy === 'resendReceived'}
      onCheck={refresh}
      onEmail={order.can.resendReceived && email ? () => void resend('received') : null}
    />
  ) : null

  return (
    <ShopPage width="max-w-5xl">
      {header}

      {/* On a phone the actions come straight after the items; from md up they close the card, as in the mockup. */}
      <article className={`${shopCard} flex flex-col`} aria-labelledby="order-title">
        {/* Who and where it stands */}
        <header className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:p-6 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 id="order-title" className="text-2xl font-bold text-slate-900">Order #{order.orderNumber}</h1>
              <OrderStatusChip status={status} />
              <OrderPaymentChip payment={order.payment} status={order.status} />
              {counterBy !== null && <Chip label={COUNTER_CHIP} tone="info" />}
              {order.staffOrder && <StaffChip />}
              {progress && <Chip label={progress} tone="neutral" />}
            </div>
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-900">{order.buyerName}</span>
              {order.guest && counterBy === null && <span className="text-slate-500"> (guest)</span>}
              <span className="text-slate-400"> · </span>
              <span className="text-slate-500">{counterBy !== null ? 'made at the counter' : 'placed'} {orderTime(order.placedAt)}{counterBy ? ` ${counterBy}` : ''}</span>
            </p>
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {email ? (
                <a href={`mailto:${email}`} className="inline-flex min-h-8 items-center gap-1.5 break-all text-cyan-700 hover:underline">
                  <EnvelopeIcon className="h-4 w-4 shrink-0" aria-hidden="true" />{email}
                </a>
              ) : (
                <span className="inline-flex min-h-8 items-center gap-1.5 text-slate-500">
                  <EnvelopeIcon className="h-4 w-4 shrink-0" aria-hidden="true" />No email, so nothing is emailed to them
                </span>
              )}
              {order.buyerPhone && (
                <a href={`tel:${order.buyerPhone.replace(/[^\d+]/g, '')}`} className="inline-flex min-h-8 items-center gap-1.5 text-cyan-700 hover:underline">
                  <PhoneIcon className="h-4 w-4 shrink-0" aria-hidden="true" />{order.buyerPhone}
                </a>
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <ViewLink path={order.orderPath} label="View order page" className="min-h-11 md:min-h-0" />
            <CopyButton text={absoluteUrl(order.orderPath)} className="min-h-11 md:min-h-0" />
          </div>
        </header>

        {payFirst && payBlock && <div className="border-b border-cyan-100">{payBlock}</div>}

        {cancelled && (
          <div role="status" className="flex gap-3 border-b border-slate-100 bg-slate-50 px-5 py-3.5 text-sm text-slate-700 sm:px-6">
            <XCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
            <div>
              <p className="font-medium text-slate-900">{cancelledLine(order)}</p>
              {order.cancelNote && <p className="mt-0.5 text-slate-600">Note to the family: “{order.cancelNote}”</p>}
            </div>
          </div>
        )}

        {/* The items */}
        <section aria-label="Items" className="px-2 pt-2 sm:px-4">
          <table className="hidden w-full text-sm md:table">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="w-44 px-3 py-2.5">Handed over</th>
                <th className="px-3 py-2.5">Item</th>
                <th className="px-3 py-2.5">For</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Price</th>
                <th className="px-3 py-2.5"><span className="sr-only">Swap size</span></th>
              </tr>
            </thead>
            <tbody>
              {groups.map(({ line: l, parts }) => (
                <React.Fragment key={l.lineId}>
                  <tr className={`border-t border-slate-100 ${isBundleLine(l) ? 'bg-amber-50/30' : l.handedOver >= l.quantity ? 'bg-emerald-50/30' : ''}`}>
                    <td className="px-3 py-3 align-middle">{isBundleLine(l) ? bundleHandCell(parts) : handCell(l)}</td>
                    <td className="max-w-[300px] px-3 py-3">{itemCell(l, parts)}</td>
                    <td className="max-w-[200px] px-3 py-3">{forCell(l)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{l.quantity}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right align-middle"><LinePrice line={l} /></td>
                    <td className="px-3 py-3 text-right">{isBundleLine(l) ? null : swapButton(l)}</td>
                  </tr>
                  {parts.map((part) => (
                    <tr key={part.lineId} className={part.handedOver >= part.quantity ? 'bg-emerald-50/30' : ''}>
                      <td className="py-2 pl-7 pr-3 align-middle">{handCell(part)}</td>
                      <td className="max-w-[300px] px-3 py-2"><div className="border-l-2 border-amber-200 pl-3">{itemCell(part)}</div></td>
                      <td className="px-3 py-2" />
                      <td className="px-3 py-2 text-right tabular-nums text-slate-700">{part.quantity}</td>
                      <td className="px-3 py-2" />
                      <td className="px-3 py-2 text-right">{swapButton(part)}</td>
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>

          <ul className="divide-y divide-slate-100 md:hidden">
            {groups.map(({ line: l, parts }) => (
              <li key={l.lineId} className={`space-y-2 px-2 py-3 ${isBundleLine(l) ? 'bg-amber-50/30' : l.handedOver >= l.quantity ? 'bg-emerald-50/30' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  {itemCell(l, parts)}
                  <span className="shrink-0 pt-0.5 text-right text-sm tabular-nums text-slate-900">
                    <LinePrice line={l} />
                    {l.quantity > 1 && <span className="block text-xs text-slate-500">{l.quantity} × {formatCents(l.unitPriceCents)}</span>}
                  </span>
                </div>
                <p className="pl-14 text-sm">{forCell(l)}</p>
                {isBundleLine(l) ? (
                  <>
                    <p className="pl-14">{bundleHandCell(parts)}</p>
                    <ul className="ml-5 space-y-2 border-l-2 border-amber-200 pl-3" aria-label={`In ${l.name}`}>
                      {parts.map((part) => (
                        <li key={part.lineId} className={`space-y-1.5 rounded-xl py-1.5 pr-1 ${part.handedOver >= part.quantity ? 'bg-emerald-50/40' : ''}`}>
                          <div className="flex items-start justify-between gap-3">
                            {itemCell(part)}
                            {part.quantity > 1 && <span className="shrink-0 pt-0.5 text-sm tabular-nums text-slate-600">× {part.quantity}</span>}
                          </div>
                          <div className="flex items-center justify-between gap-2 pl-10">
                            {handCell(part)}
                            {swapButton(part)}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 pl-12">
                    {handCell(l)}
                    {swapButton(l)}
                  </div>
                )}
              </li>
            ))}
          </ul>

          <dl className="ml-auto max-w-xs space-y-1 border-t border-slate-100 px-3 py-3 text-sm">
            {off && (
              <>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Items</dt><dd className="tabular-nums text-slate-700">{formatCents(off.itemsCents)}</dd></div>
                <DiscountRows view={off} />
              </>
            )}
            {tax.addedRows.length > 0 && (
              <>
                {!off && <div className="flex justify-between gap-3"><dt className="text-slate-500">Subtotal</dt><dd className="tabular-nums text-slate-700">{formatCents(tax.subtotalCents)}</dd></div>}
                {tax.addedRows.map((r) => (
                  <div key={r.label} className="flex justify-between gap-3"><dt className="text-slate-500">{r.label}</dt><dd className="tabular-nums text-slate-700">{formatCents(r.cents)}</dd></div>
                ))}
              </>
            )}
            <div className="flex justify-between gap-3 font-semibold text-slate-900"><dt>Total</dt><dd className="tabular-nums">{formatCents(order.totalCents)}</dd></div>
            {tax.includedNote && <p className="text-right text-xs text-slate-500">{tax.includedNote}</p>}
          </dl>
        </section>

        {!payFirst && payBlock && <div className="border-t border-slate-100">{payBlock}</div>}

        {/* The actions: the next step first on a phone, on the right from md up; More and Print slip after it */}
        {(moreItems.length > 0 || !cancelled) && (
          <footer className="z-10 flex flex-col gap-2 border-t border-slate-100 bg-white/95 px-5 py-3.5 md:sticky md:bottom-0 md:order-last md:flex-row md:items-center md:justify-between md:rounded-b-2xl md:px-6 md:backdrop-blur">
            <div className="order-last flex items-center gap-2 md:order-none">
              {moreItems.length > 0 && (
                <KebabMenu label="More for this order" triggerText="More" items={moreItems} width={240} busy={busy === 'resendReady' || busy === 'resendReceived'} className="min-h-11 border border-slate-200 bg-white text-slate-700 md:min-h-0" />
              )}
              {!cancelled && <HeaderLink href={slipsHref({ ids: [order.orderId] })} icon={PrinterIcon} className="flex-1 md:flex-none">Print slip</HeaderLink>}
            </div>
            <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:justify-end">
              {/* Nothing to tick when the order has no email: nobody would be told. */}
              {actions.primary === 'ready' && email && (
                <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700 md:mr-1 md:min-h-0">
                  <input type="checkbox" checked={notifyReady} onChange={(e) => setNotifyReady(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500" />
                  Email the family
                </label>
              )}
              {(actions.primary || actions.secondary.length > 0) && (
                <div className="flex flex-col gap-2 md:flex-row-reverse">
                  {actions.primary && actionButton(actions.primary, true)}
                  {[...actions.secondary].reverse().map((a) => actionButton(a, false))}
                </div>
              )}
              {!actions.primary && !cancelled && status === 'handed_over' && (
                <p className="flex items-center gap-1.5 py-1 text-sm font-medium text-emerald-700">
                  <CheckCircleIcon className="h-5 w-5" aria-hidden="true" />
                  {order.handedOverAt ? `All handed over ${orderTime(order.handedOverAt)}` : 'All handed over'}
                </p>
              )}
            </div>
          </footer>
        )}

        {/* Details and history */}
        <div className="grid gap-6 border-t border-slate-100 p-5 sm:p-6 md:grid-cols-2">
          <section aria-labelledby="order-details">
            <h2 id="order-details" className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Details</h2>
            <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm">
              <dt className="text-slate-500">Get by</dt>
              <dd className="flex items-center gap-1.5 font-medium text-slate-900">
                {order.fulfilment === 'send_home' ? <TruckIcon className="h-4 w-4 text-teal-600" aria-hidden="true" /> : <HomeIcon className="h-4 w-4 text-teal-600" aria-hidden="true" />}
                {fulfilmentLong(order.fulfilment)}
              </dd>

              <dt className="text-slate-500">Payment</dt>
              <dd className="text-slate-900">
                <span className="font-medium">{paymentSummary(order)}</span>
                {heldUntil && <span className="block text-xs text-slate-500">{heldUntil}</span>}
                {canFinance && order.chargeId && (
                  <button type="button" onClick={() => setDialog({ kind: 'charge' })} className="ml-0 mt-0.5 block cursor-pointer text-sm font-medium text-cyan-700 hover:underline">
                    Open payment
                  </button>
                )}
              </dd>

              {order.discountCode && (
                <>
                  <dt className="pt-1 text-slate-500">Code</dt>
                  <dd className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <CopyChip text={order.discountCode} size="sm" />
                    <Link href={DISCOUNTS_PATH} className="text-sm font-medium text-cyan-700 hover:underline">Discount codes</Link>
                  </dd>
                </>
              )}

              <dt className="text-slate-500">Family’s note</dt>
              <dd className={order.note ? 'whitespace-pre-line break-words text-slate-900' : 'text-slate-400'}>{order.note ? `“${order.note}”` : 'None'}</dd>

              <dt className="pt-2 text-slate-500"><label htmlFor="office-note">Office note</label></dt>
              <dd>
                <textarea
                  id="office-note"
                  rows={2}
                  value={noteDraft ?? order.officeNote ?? ''}
                  onChange={(e) => { setNoteDraft(e.target.value); setNoteState('idle') }}
                  onBlur={() => void saveNote()}
                  maxLength={OFFICE_NOTE_MAX}
                  placeholder="Add a note only staff see"
                  className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-transparent focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <p className="mt-0.5 h-4 text-xs" aria-live="polite">
                  {noteState === 'saving' && <span className="text-slate-500">Saving…</span>}
                  {noteState === 'saved' && noteDraft === null && <span className="text-emerald-700">Saved</span>}
                  {noteState === 'error' && <button type="button" onClick={() => void saveNote()} className="font-medium text-rose-700 underline">Didn’t save. Try again</button>}
                </p>
              </dd>
            </dl>
          </section>

          <section aria-labelledby="order-history">
            <h2 id="order-history" className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">History</h2>
            {order.history.length === 0 ? (
              <p className="text-sm text-slate-500">Nothing yet.</p>
            ) : (
              <ol className="space-y-2 border-l-2 border-slate-100 pl-4">
                {order.history.map((h, i) => (
                  <li key={`${h.at}-${i}`} className="relative text-sm">
                    <span className="absolute -left-[1.4rem] top-1.5 h-2 w-2 rounded-full bg-slate-300" aria-hidden="true" />
                    <span className="block text-xs text-slate-500">{orderTime(h.at)}</span>
                    <span className="text-slate-800">{h.text}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

      </article>

      <SwapSizeModal
        order={order}
        line={dialog?.kind === 'swap' ? dialog.line : null}
        onClose={() => setDialog(null)}
        onSwapped={(next, label) => { setOrder(next); setDialog(null); notify(`Swapped to ${label}`, 'success') }}
      />
      <RecordPaymentModal
        order={order}
        open={dialog?.kind === 'payment'}
        onClose={() => setDialog(null)}
        onRecorded={(next, kind) => { setOrder(next); setDialog(null); notify(`${kind === 'cash' ? 'Cash' : kind === 'cheque' ? 'Cheque' : 'Payment'} recorded.${orderEmail(next) ? ' A receipt is on its way to the family.' : ''}`, 'success') }}
      />
      <CancelOrderModal
        order={order}
        open={dialog?.kind === 'cancel'}
        canFinance={canFinance}
        onClose={() => setDialog(null)}
        onCancelled={(next) => { setOrder(next); setDialog(null); notify(`Order #${next.orderNumber} cancelled`, 'success'); void refreshCount(true) }}
        onOpenPayment={() => setDialog({ kind: 'charge' })}
      />
      {canFinance && (
        <ChargeDetailModal
          chargeId={dialog?.kind === 'charge' ? order.chargeId : null}
          onClose={() => setDialog(null)}
          onChanged={() => refresh()}
          fromOrder
        />
      )}
    </ShopPage>
  )
}
