'use client'

// Shop → Orders (mockup 5): the orders that reached the office, newest first,
// in tabs New / Ready / Handed over / Cancelled / All with their counts, a
// search (order number, buyer, student), four tiles above, a table on wide
// screens and cards on a phone. A row opens the order. Ticked rows can be
// marked ready (families emailed) or printed as packing slips in one go. The
// header links to Totals by item, Packing slips and the CSV export. A shop
// with no orders yet shows its link to share.
//
// A tab change or a search keeps the last rows on screen, dimmed, until the
// new ones arrive; nothing blanks the page.
//
// Slice 5: New order (selling at the counter) is the header's main button,
// with Hand out beside the other links; counter orders carry a Counter chip
// and who made them, and the Counter chip by the search shows only those.
// Slice 8: a staff member's own order carries a Staff chip.

import React, { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowDownTrayIcon,
  ChartBarIcon,
  CheckCircleIcon,
  GiftIcon,
  InboxStackIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  PrinterIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import EmptyState from '@/components/ui/EmptyState'
import { Button } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import { useDebouncedParam, useFilterParams } from '@/hooks/useFilterParams'
import { formatCents } from '@/lib/paymentField'
import { can } from '@/lib/permissions'
import {
  BULK_MAX,
  COUNTER_CHIP,
  COUNTER_FILTER,
  EMPTY_ORDER_TAB,
  HANDOUT_PATH,
  NEW_ORDER_PATH,
  ORDER_TABS,
  TOTALS_PATH,
  bulkReadyMessage,
  isOrderTab,
  orderHref,
  orderTabLabel,
  orderTiles,
  ordersCsvName,
  rowSummary,
  schoolToday,
  slipsHref,
  tabStatus,
  type OrderTab,
  type OrderTile,
} from '@/lib/shopOrders'
import { downloadShopOrdersCsv, listShopOrders, markShopOrdersReady } from '@/services/shopOrdersService'
import type { ShopOrderList, ShopOrderRow } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useShopOrdersStore } from '@/store/useShopOrdersStore'
import { useUserStore } from '@/store/useUserStore'
import { LinkField } from '../CopyLink'
import { Chip, ShopPage, StaffChip, shopCard } from '../shopUi'
import { HeaderLink, OrderPaymentChip, OrderStatusChip, Placeholder, headerButtonClass } from './ordersUi'

const newOrderClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:from-cyan-600 hover:to-teal-600 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 motion-reduce:active:scale-100 sm:min-h-0'

const TILE_VALUE: Record<OrderTile['tone'], string> = {
  cyan: 'text-cyan-700',
  slate: 'text-slate-900',
  amber: 'text-amber-800',
  emerald: 'text-emerald-700',
}

const checkbox = 'h-4 w-4 cursor-pointer rounded border-slate-300 text-cyan-600 focus:ring-cyan-500'
const NONE: ReadonlySet<string> = new Set()

export default function ShopOrders() {
  const router = useRouter()
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  const setNewOrders = useShopOrdersStore((s) => s.setNewOrders)
  const shopPath = useShopOrdersStore((s) => s.shopPath)
  const loadSummary = useShopOrdersStore((s) => s.load)
  // AuthGuard sends away anyone without the shop, but not before the first render.
  const ready = !!user.id && can(user, 'shop')

  const filters = useFilterParams()
  const tabParam = filters.get('tab', 'new')
  const tab: OrderTab = isOrderTab(tabParam) ? tabParam : 'new'
  const urlQuery = filters.get('q')
  const [query, setQuery] = useDebouncedParam(filters, 'q')
  const counterOnly = filters.get('channel') === COUNTER_FILTER
  const channel = counterOnly ? ('counter' as const) : null
  const key = `${tab}|${urlQuery.trim()}|${channel ?? ''}`

  const [list, setList] = useState<ShopOrderList | null>(null)
  // Which tab and search the rows on screen are for.
  const [shownKey, setShownKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const reload = () => setTick((t) => t + 1)
  const [loadingMore, setLoadingMore] = useState(false)
  // Ticked rows belong to the rows they were ticked on: a new tab or search starts with none.
  const [selection, setSelection] = useState<{ key: string | null; ids: ReadonlySet<string> }>({ key: null, ids: NONE })
  const [bulkBusy, setBulkBusy] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (!ready) return
    let live = true
    listShopOrders({ status: tabStatus(tab), q: urlQuery, channel })
      .then((res) => {
        if (!live) return
        setList(res.data)
        setError(null)
        setShownKey(key)
        setNewOrders(res.data.counts.new)
      })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load the orders')) })
    return () => { live = false }
  }, [ready, tab, urlQuery, channel, key, tick, setNewOrders])

  // The tab and search on screen now, for answers that arrive after a change (older orders).
  const keyRef = useRef(key)
  useEffect(() => { keyRef.current = key }, [key])

  // The shop's link, for the empty state.
  useEffect(() => {
    if (ready && list && list.counts.all === 0) void loadSummary()
  }, [ready, list, loadSummary])

  const rows = list?.orders ?? []
  const stale = shownKey !== key
  const selected = selection.key === shownKey ? selection.ids : NONE
  const setSelected = (next: (ids: ReadonlySet<string>) => ReadonlySet<string>) =>
    setSelection((s) => ({ key: shownKey, ids: next(s.key === shownKey ? s.ids : NONE) }))
  const searching = urlQuery.trim().length > 0
  const chosen = rows.filter((r) => selected.has(r.orderId))
  const chosenNew = chosen.filter((r) => r.status === 'new')
  const allTicked = rows.length > 0 && rows.every((r) => selected.has(r.orderId))

  const toggle = (orderId: string) =>
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(orderId)) next.delete(orderId)
      else if (next.size < BULK_MAX) next.add(orderId)
      return next
    })
  const toggleAll = () => setSelected(() => (allTicked ? NONE : new Set(rows.slice(0, BULK_MAX).map((r) => r.orderId))))
  const untickAll = () => setSelected(() => NONE)

  const loadMore = async () => {
    if (!list?.next || loadingMore) return
    setLoadingMore(true)
    const asked = key
    try {
      const res = await listShopOrders({ status: tabStatus(tab), q: urlQuery, channel, before: list.next })
      if (keyRef.current !== asked) return
      setList((l) => (l ? { ...res.data, orders: [...l.orders, ...res.data.orders.filter((o) => !l.orders.some((x) => x.orderId === o.orderId))] } : res.data))
    } catch (err) {
      notify(errorMessage(err, 'Could not load more orders'), 'error')
    } finally {
      setLoadingMore(false)
    }
  }

  const markReady = async () => {
    if (bulkBusy || chosenNew.length === 0) return
    setBulkBusy(true)
    try {
      const res = await markShopOrdersReady(chosenNew.map((r) => r.orderId), true)
      notify(bulkReadyMessage({ ready: res.data.ready, skipped: res.data.skipped + (chosen.length - chosenNew.length) }), 'success')
      untickAll()
      reload()
    } catch (err) {
      notify(errorMessage(err, 'Could not mark them ready'), 'error')
    } finally {
      setBulkBusy(false)
    }
  }

  const exportCsv = async () => {
    if (exporting) return
    setExporting(true)
    try {
      await downloadShopOrdersCsv({ status: tabStatus(tab), q: urlQuery }, ordersCsvName(tabStatus(tab), schoolToday()))
    } catch (err) {
      notify(errorMessage(err, 'Could not export the orders'), 'error')
    } finally {
      setExporting(false)
    }
  }

  const slipsForTab = slipsHref({ status: tab === 'ready' ? 'ready' : 'new' })

  const header = (
    <>
      <AdminBackLink className="-mb-2 self-start" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <InboxStackIcon className="h-7 w-7 text-cyan-500" />
            Orders
          </h1>
          <p className="mt-1 text-slate-500">Hand out what families ordered. Marking an order ready emails the family.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 self-stretch sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:self-start xl:shrink-0 xl:flex-nowrap">
          <Link href={NEW_ORDER_PATH} className={`${newOrderClass} col-span-2 sm:order-last`}>
            <PlusIcon className="h-4 w-4" aria-hidden="true" />New order
          </Link>
          <HeaderLink href={HANDOUT_PATH} icon={GiftIcon} className="px-2 text-xs sm:px-3.5 sm:text-sm">Hand out</HeaderLink>
          <HeaderLink href={TOTALS_PATH} icon={ChartBarIcon} className="px-2 text-xs sm:px-3.5 sm:text-sm">Totals by item</HeaderLink>
          <HeaderLink href={slipsForTab} icon={PrinterIcon} className="px-2 text-xs sm:px-3.5 sm:text-sm">Packing slips</HeaderLink>
          <button type="button" onClick={() => void exportCsv()} disabled={exporting || !list || list.counts.all === 0} className={`${headerButtonClass} px-2 text-xs sm:px-3.5 sm:text-sm`}>
            <ArrowDownTrayIcon className={`h-4 w-4 ${exporting ? 'motion-safe:animate-bounce' : ''}`} aria-hidden="true" />
            {exporting ? 'Exporting…' : 'Export'}
          </button>
        </div>
      </div>
    </>
  )

  // ── First load and errors ──
  if (!list) {
    return (
      <ShopPage>
        {header}
        {error ? (
          <div className={`${shopCard} p-6`}>
            <p role="alert" className="text-sm text-rose-600">{error}</p>
            <Button variant="secondary" className="mt-3" onClick={reload}>Try again</Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className={`${shopCard} space-y-2 p-4`}><Placeholder className="h-7 w-16" /><Placeholder className="h-3 w-32" /></div>
              ))}
            </div>
            <div className={`${shopCard} space-y-4 p-5`} aria-busy="true" aria-label="Loading the orders">
              <Placeholder className="h-5 w-72 max-w-full" />
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-4">
                  <Placeholder className="h-4 w-4" />
                  <div className="flex-1 space-y-1.5"><Placeholder className="h-3.5 w-24" /><Placeholder className="h-3 w-40" /></div>
                  <Placeholder className="hidden h-3 w-48 md:block" />
                  <Placeholder className="h-5 w-14 rounded-full" />
                </div>
              ))}
            </div>
          </>
        )}
      </ShopPage>
    )
  }

  // ── A shop with no orders yet ──
  if (list.counts.all === 0) {
    return (
      <ShopPage>
        {header}
        <div className={shopCard}>
          <EmptyState
            icon={InboxStackIcon}
            iconClassName="text-cyan-300"
            className="py-12"
            title="No orders yet"
            description="Orders show here as families place them: pay-at-the-office orders at once, card orders once they’re paid. Share your shop’s link to get the first one."
          />
          <div className="mx-auto max-w-xl px-5 pb-8">
            {shopPath ? <LinkField path={shopPath} /> : (
              <p className="text-center text-sm text-slate-500">
                Your shop’s link is in <Link href="/admin-panel/shop/settings" className="font-medium text-cyan-700 hover:underline">Shop settings</Link>.
              </p>
            )}
          </div>
        </div>
      </ShopPage>
    )
  }

  const tiles = orderTiles(list.tiles)
  // New and Ready open their tab; Sold this month opens this month's totals.
  const tileTab = (t: OrderTile): OrderTab | null => (t.key === 'newOrders' ? 'new' : t.key === 'readyWaiting' ? 'ready' : null)
  const tileClass = `${shopCard} block w-full cursor-pointer p-3 text-left sm:p-4 transition-colors hover:border-cyan-200 hover:bg-cyan-50/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500`

  const orderCell = (r: ShopOrderRow) => {
    const s = rowSummary(r)
    return (
      <div className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <Link href={orderHref(r.orderId)} className="shrink-0 font-semibold text-slate-900 hover:text-cyan-700" onClick={(e) => e.stopPropagation()}>
            {s.number}
          </Link>
          {s.counterBy !== null && <Chip label={COUNTER_CHIP} tone="info" />}
          {r.staffOrder && <StaffChip />}
          {s.counterBy && <span className="min-w-0 truncate text-[11px] text-slate-500" title={`Made at the counter ${s.counterBy}`}>{s.counterBy}</span>}
        </span>
        <p className="truncate text-xs text-slate-500" title={s.buyer}>{s.placed} · {s.buyer}</p>
      </div>
    )
  }

  const paymentCell = (r: ShopOrderRow) => {
    const s = rowSummary(r)
    return (
      <div className="flex flex-col items-start gap-0.5">
        <OrderPaymentChip payment={r.payment} status={r.status} />
        {s.hold && <span className="text-[11px] text-slate-500">{s.hold}</span>}
      </div>
    )
  }

  const renderRows = () => {
    if (rows.length === 0) {
      if (counterOnly && !searching) {
        return (
          <EmptyState
            icon={InboxStackIcon}
            iconClassName="text-cyan-300"
            title={tab === 'all' ? 'No counter orders yet' : `No ${ORDER_TABS.find((t) => t.tab === tab)?.label.toLowerCase()} counter orders`}
            description="Orders the office makes with New order show here."
            action={<Button variant="secondary" onClick={() => filters.setParams({ channel: null })} className="min-h-11 sm:min-h-0">Show every order</Button>}
          />
        )
      }
      if (searching) {
        return (
          <EmptyState
            icon={MagnifyingGlassIcon}
            title={`No ${tab === 'all' ? '' : `${ORDER_TABS.find((t) => t.tab === tab)?.label.toLowerCase()} `}orders match “${urlQuery.trim()}”`}
            description="Search by order number, the buyer’s name or email, or a student’s name."
            action={tab !== 'all' ? <Button variant="secondary" onClick={() => filters.setParams({ tab: 'all' })} className="min-h-11 sm:min-h-0">Search all orders</Button> : undefined}
          />
        )
      }
      return <EmptyState icon={CheckCircleIcon} iconClassName="text-emerald-300" title={EMPTY_ORDER_TAB[tab].title} description={EMPTY_ORDER_TAB[tab].description} />
    }
    return (
      <>
        {/* Wide screens: a table */}
        <table className="hidden w-full table-fixed text-sm lg:table">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <th className="w-12 py-3 pl-5 pr-1">
                <input type="checkbox" className={checkbox} checked={allTicked} onChange={toggleAll} aria-label={allTicked ? 'Untick every order' : 'Tick every order shown'} />
              </th>
              <th className="w-[19%] px-3 py-3">Order</th>
              <th className="w-[17%] px-3 py-3">For</th>
              <th className="px-3 py-3">Items</th>
              <th className="w-[9%] px-3 py-3">Get by</th>
              {tab === 'all' && <th className="w-[10%] px-3 py-3">Status</th>}
              <th className="w-[14%] px-3 py-3">Payment</th>
              <th className="w-[9%] px-5 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const s = rowSummary(r)
              const ticked = selected.has(r.orderId)
              return (
                <tr
                  key={r.orderId}
                  onClick={() => router.push(orderHref(r.orderId))}
                  className={`cursor-pointer border-b border-slate-50 transition-colors last:border-0 ${ticked ? 'bg-cyan-50/50' : 'hover:bg-cyan-50/30'} ${r.status === 'cancelled' ? 'text-slate-500' : ''}`}
                >
                  <td className="py-3 pl-5 pr-1" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" className={checkbox} checked={ticked} onChange={() => toggle(r.orderId)} aria-label={`Tick order ${s.number}`} />
                  </td>
                  <td className="px-3 py-3">{orderCell(r)}</td>
                  <td className="px-3 py-3"><span className="line-clamp-2 break-words text-slate-800">{s.forWhom}</span></td>
                  <td className="px-3 py-3">
                    <span className="line-clamp-2 break-words text-slate-700" title={s.items}>{s.items}</span>
                    {s.progress && <span className="mt-0.5 block text-xs font-medium text-teal-700">{s.progress}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-700">{s.getBy}</td>
                  {tab === 'all' && <td className="px-3 py-3"><OrderStatusChip status={r.status} /></td>}
                  <td className="px-3 py-3">{paymentCell(r)}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums text-slate-900">{formatCents(r.totalCents)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {/* Phones and tablets: one card per order */}
        <ul className="divide-y divide-slate-100 lg:hidden">
          {rows.map((r) => {
            const s = rowSummary(r)
            const ticked = selected.has(r.orderId)
            return (
              <li key={r.orderId} className={`flex items-start gap-1 py-1 pl-1.5 pr-3 ${ticked ? 'bg-cyan-50/50' : ''}`}>
                <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                  <input type="checkbox" className={checkbox} checked={ticked} onChange={() => toggle(r.orderId)} aria-label={`Tick order ${s.number}`} />
                </label>
                <Link href={orderHref(r.orderId)} className="min-w-0 flex-1 space-y-1 rounded-xl py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold text-slate-900">{s.number} <span className="font-normal text-slate-500">· {s.placed}</span></span>
                    <span className="shrink-0 font-semibold tabular-nums text-slate-900">{formatCents(r.totalCents)}</span>
                  </span>
                  <span className="block truncate text-sm text-slate-700">{s.buyer}{s.forWhom !== '—' && <span className="text-slate-500"> · for {s.forWhom}</span>}</span>
                  <span className="line-clamp-2 text-xs text-slate-500">{s.items}</span>
                  <span className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-slate-600">
                    {tab === 'all' && <OrderStatusChip status={r.status} />}
                    <OrderPaymentChip payment={r.payment} status={r.status} />
                    {s.counterBy !== null && <Chip label={COUNTER_CHIP} tone="info" />}
                    {r.staffOrder && <StaffChip />}
                    {s.counterBy && <span className="text-slate-500">{s.counterBy} ·</span>}
                    <span>{s.getBy}</span>
                    {s.progress && <span className="font-medium text-teal-700">· {s.progress}</span>}
                    {s.hold && <span className="text-slate-500">· {s.hold}</span>}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>

        {list.next && (
          <div className="border-t border-slate-100 px-5 py-3 text-center">
            <Button variant="secondary" loading={loadingMore} onClick={() => void loadMore()} className="min-h-11 sm:min-h-0">
              {loadingMore ? 'Loading…' : 'Show older orders'}
            </Button>
          </div>
        )}
      </>
    )
  }

  return (
    <ShopPage>
      {header}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => {
          const toTab = tileTab(t)
          const body = (
            <>
              <span className={`block text-xl font-bold tabular-nums sm:text-2xl ${TILE_VALUE[t.tone]}`}>{t.value}</span>
              <span className="mt-0.5 block text-xs text-slate-500">{t.label}</span>
            </>
          )
          if (toTab) {
            return (
              <button key={t.key} type="button" onClick={() => filters.setParams({ tab: toTab === 'new' ? null : toTab, q: null })} className={`${tileClass} ${tab === toTab && !searching ? '!border-cyan-300' : ''}`}>
                {body}
              </button>
            )
          }
          if (t.key === 'soldThisMonthCents') return <Link key={t.key} href={`${TOTALS_PATH}?range=month`} className={tileClass}>{body}</Link>
          return <div key={t.key} className={`${shopCard} p-3 sm:p-4`}>{body}</div>
        })}
      </div>

      <div className={`${shopCard} overflow-hidden`}>
        <div className="flex flex-col gap-3 px-4 pt-3 sm:px-5 md:flex-row md:items-end md:justify-between">
          <div className="-mx-1 flex gap-5 overflow-x-auto border-b border-slate-200 px-1 md:border-b-0" role="tablist" aria-label="Orders by status">
            {ORDER_TABS.map((t) => (
              <button
                key={t.tab}
                type="button"
                role="tab"
                aria-selected={tab === t.tab}
                onClick={() => filters.setParams({ tab: t.tab === 'new' ? null : t.tab })}
                className={`-mb-px min-h-11 shrink-0 cursor-pointer border-b-2 px-0.5 pb-2 text-sm font-medium transition-colors md:min-h-0 ${tab === t.tab ? 'border-cyan-600 text-cyan-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
              >
                {orderTabLabel(t.tab, list.counts)}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 pb-3">
            <button
              type="button"
              aria-pressed={counterOnly}
              onClick={() => filters.setParams({ channel: counterOnly ? null : COUNTER_FILTER })}
              title="Only orders made at the counter"
              className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none md:min-h-9 ${
                counterOnly ? 'border-cyan-300 bg-cyan-50 text-cyan-800' : 'border-slate-200 bg-white text-slate-600 hover:border-cyan-200 hover:text-cyan-800'
              }`}
            >
              {counterOnly && <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />}
              {COUNTER_CHIP}
            </button>
            <div className="relative min-w-0 flex-1 md:w-72 md:flex-none">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search number, name or student"
                aria-label="Search orders"
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 md:py-2"
              />
            </div>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="flex flex-col gap-2 border-y border-cyan-100 bg-cyan-50 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5" role="region" aria-label="Ticked orders">
            <span className="flex items-center gap-2 text-sm font-medium text-cyan-800">
              {selected.size} selected
              <button type="button" onClick={untickAll} className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-cyan-700 hover:bg-cyan-100" aria-label="Untick all">
                <XMarkIcon className="h-4 w-4" />
              </button>
            </span>
            <span className="grid grid-cols-2 gap-2 sm:flex">
              <HeaderLink href={slipsHref({ ids: [...selected] })} icon={PrinterIcon}>Print slips</HeaderLink>
              <Button onClick={() => void markReady()} loading={bulkBusy} disabled={chosenNew.length === 0} className="min-h-11 sm:min-h-0" title={chosenNew.length === 0 ? 'Only new orders can be marked ready' : undefined}>
                Mark ready and email
              </Button>
            </span>
          </div>
        )}

        <div className={`border-t border-slate-100 transition-opacity duration-150 motion-reduce:transition-none ${stale ? 'opacity-50' : ''}`} aria-busy={stale}>
          {renderRows()}
        </div>
        {error && <p role="alert" className="border-t border-rose-100 bg-rose-50 px-5 py-2 text-sm text-rose-700">{error} <button type="button" className="font-medium underline" onClick={reload}>Try again</button></p>}
      </div>
    </ShopPage>
  )
}
