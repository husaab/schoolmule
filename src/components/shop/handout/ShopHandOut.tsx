'use client'

// Shop → Hand out (slice 5): the orders waiting to be handed over, for
// someone at a classroom door with a phone. Phone first: a search, the grade
// chips, pickup / sent home, and a card per order with big tick boxes. Open
// to `shop.handout` (who sees nothing else of the shop) and to `shop` (the
// office, from a link in the Orders header). No prices, totals, contact
// details or notes are ever on this screen; an unpaid order can't be ticked.
//
// The filters live in the URL (and are remembered), so a teacher who comes
// back finds their grade still picked. A filter change or Refresh keeps the
// cards on screen, dimmed, until the new ones arrive; a tick never reloads.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeftIcon, ArrowPathIcon, CheckCircleIcon, GiftIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import EmptyState from '@/components/ui/EmptyState'
import { Button } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { useDebouncedParam, useFilterParams, useRememberedHref } from '@/hooks/useFilterParams'
import { can, canOpenPath } from '@/lib/permissions'
import {
  HANDOUT_FULFILMENT,
  HANDOUT_PATH,
  NOT_PAID_HANDOUT,
  ORDERS_PATH,
  gradeName,
  handoutEmpty,
  isFulfilment,
  replaceHandoutOrder,
  sortGrades,
  waitingLine,
} from '@/lib/shopOrders'
import { isApiError } from '@/services/apiClient'
import { listHandoutOrders } from '@/services/shopHandoutService'
import type { HandoutList, HandoutOrder } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useShopHandoutStore } from '@/store/useShopHandoutStore'
import { useUserStore } from '@/store/useUserStore'
import { ShopPage, shopCard } from '../shopUi'
import { Placeholder } from '../orders/ordersUi'
import HandoutCard from './HandoutCard'

const chip = (on: boolean) =>
  `min-h-11 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none ${
    on ? 'border-cyan-300 bg-cyan-50 text-cyan-800' : 'border-slate-200 bg-white text-slate-600 hover:border-cyan-200 hover:text-cyan-800'
  }`

export default function ShopHandOut() {
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  const setWaiting = useShopHandoutStore((s) => s.setWaiting)
  const ready = !!user.id && canOpenPath(HANDOUT_PATH, user)
  const office = can(user, 'shop')
  const ordersHref = useRememberedHref(ORDERS_PATH)

  const filters = useFilterParams()
  const grade = filters.get('grade') || null
  const getParam = filters.get('get')
  const fulfilment = isFulfilment(getParam) ? getParam : null
  const urlQuery = filters.get('q')
  const [query, setQuery] = useDebouncedParam(filters, 'q')
  const key = `${grade ?? ''}|${fulfilment ?? ''}|${urlQuery.trim()}`

  const [list, setList] = useState<HandoutList | null>(null)
  const [shownKey, setShownKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [loadedTick, setLoadedTick] = useState(0)
  const reload = () => setTick((t) => t + 1)

  useEffect(() => {
    if (!ready) return
    let live = true
    listHandoutOrders({ grade, fulfilment, q: urlQuery })
      .then((res) => {
        if (!live) return
        setList(res.data)
        setShownKey(key)
        setLoadedTick(tick)
        setError(null)
        // The whole list is what the menu's count says.
        if (!grade && !fulfilment && !urlQuery.trim()) setWaiting(res.data.orders.length)
      })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load the orders')) })
    return () => { live = false }
  }, [ready, grade, fulfilment, urlQuery, key, tick, setWaiting])

  const stale = shownKey !== key || loadedTick !== tick
  const orders = list?.orders ?? []
  // The grade picked stays a chip after its last order is handed over.
  const grades = sortGrades([...(list?.grades ?? []), grade])

  const onAnswer = (next: HandoutOrder) => setList((l) => (l ? { ...l, orders: replaceHandoutOrder(l.orders, next) } : l))
  const onRefused = (order: HandoutOrder, err: unknown) => {
    if (isApiError(err) && err.code === 'NOT_PAID') {
      setList((l) => (l ? { ...l, orders: replaceHandoutOrder(l.orders, { ...order, paid: false }) } : l))
      notify(NOT_PAID_HANDOUT, 'error')
      return
    }
    notify(errorMessage(err, 'That didn’t save. Try again.'), 'error')
    reload()
  }

  const setGrade = (g: string | null) => filters.setParams({ grade: g })
  const setFulfilment = (f: string | null) => filters.setParams({ get: f })
  const empty = handoutEmpty({ grade, fulfilment, q: urlQuery })

  const header = (
    <div className="flex flex-col gap-3">
      {office && (
        <Link href={ordersHref} className="-mb-1 inline-flex items-center gap-1.5 self-start rounded text-sm font-medium text-cyan-700 hover:text-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
          <ArrowLeftIcon className="h-4 w-4" /> Orders
        </Link>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <GiftIcon className="h-7 w-7 text-cyan-500" aria-hidden="true" />
            Hand out
          </h1>
          <p className="mt-1 text-slate-500">Tick each item as you hand it over.</p>
        </div>
        <Button variant="secondary" onClick={reload} disabled={!list && !error} className="min-h-11 shrink-0" aria-label="Refresh the list">
          <ArrowPathIcon className={`h-5 w-5 ${list && stale ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>
    </div>
  )

  const filterBar = (
    <div className="sticky top-20 z-20 -mx-4 space-y-2.5 border-b border-slate-200/70 bg-slate-50/95 px-4 pb-3 pt-2 backdrop-blur supports-[backdrop-filter]:bg-slate-50/80 lg:-mx-8 lg:px-8">
      <div className="relative">
        <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search a student or order number"
          aria-label="Search a student or order number"
          className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-3 text-base focus:outline-none focus:ring-2 focus:ring-cyan-500 sm:text-sm"
        />
      </div>
      {grades.length > 0 && (
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] lg:-mx-8 lg:px-8 [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max gap-2" role="group" aria-label="Show a grade">
            <button type="button" aria-pressed={!grade} onClick={() => setGrade(null)} className={chip(!grade)}>All grades</button>
            {grades.map((g) => (
              <button key={g} type="button" aria-pressed={grade === g} onClick={() => setGrade(grade === g ? null : g)} className={chip(grade === g)}>
                {gradeName(g)}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2" role="group" aria-label="Pickup or sent home">
          {HANDOUT_FULFILMENT.map((f) => (
            <button key={f.label} type="button" aria-pressed={fulfilment === f.value} onClick={() => setFulfilment(f.value)} className={chip(fulfilment === f.value)}>
              {f.label}
            </button>
          ))}
        </div>
        {list && <p className="text-sm text-slate-500" aria-live="polite">{waitingLine(orders.length)}</p>}
      </div>
    </div>
  )

  const renderBody = () => {
    if (!list) {
      if (error) {
        return (
          <div className={`${shopCard} p-6`}>
            <p role="alert" className="text-sm text-rose-600">{error}</p>
            <Button variant="secondary" className="mt-3 min-h-11" onClick={reload}>Try again</Button>
          </div>
        )
      }
      return (
        <div className="grid gap-4 lg:grid-cols-2" aria-busy="true" aria-label="Loading the orders">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${shopCard} space-y-3 p-4`}>
              <div className="flex justify-between gap-3"><Placeholder className="h-6 w-48" /><Placeholder className="h-6 w-20 rounded-full" /></div>
              <Placeholder className="h-3.5 w-32" />
              {[0, 1].map((j) => (
                <div key={j} className="flex items-center gap-3 pt-2"><Placeholder className="h-11 w-11 rounded-xl" /><div className="flex-1 space-y-1.5"><Placeholder className="h-4 w-40" /><Placeholder className="h-3 w-20" /></div><Placeholder className="h-9 w-9 rounded-lg" /></div>
              ))}
            </div>
          ))}
        </div>
      )
    }
    if (orders.length === 0) {
      return (
        <div className={shopCard}>
          <EmptyState
            icon={CheckCircleIcon}
            iconClassName="text-emerald-300"
            className="py-14"
            title={empty.title}
            description={empty.description}
            action={empty.filtered ? <Button variant="secondary" className="min-h-11" onClick={() => filters.setParams({ grade: null, get: null, q: null })}>Show every order</Button> : undefined}
          />
        </div>
      )
    }
    return (
      <div className={`grid items-start gap-4 transition-opacity duration-150 motion-reduce:transition-none lg:grid-cols-2 ${stale ? 'opacity-60' : ''}`} aria-busy={stale}>
        {orders.map((o) => (
          <HandoutCard key={o.orderId} order={o} onAnswer={onAnswer} onRefused={onRefused} />
        ))}
      </div>
    )
  }

  // Nothing waiting at all: a quiet "All handed over", without filters to play with.
  const nothingAtAll = Boolean(list) && orders.length === 0 && !empty.filtered

  return (
    <ShopPage width="max-w-6xl">
      {header}
      {!nothingAtAll && filterBar}
      {renderBody()}
      {error && list && (
        <p role="alert" className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error} <button type="button" className="font-medium underline" onClick={reload}>Try again</button>
        </p>
      )}
    </ShopPage>
  )
}
