'use client'

// Shop → Orders → Totals by item (mockup 10, right): for a range of dates
// (this week, this month, the last 30 days, or two dates; school time), how
// many of each product and size were ordered, handed over and still to hand
// over, and their amount. What the office sends the supplier. Download CSV
// and Print; only the table prints. The range is in the URL, so it is
// remembered. Bundles (slice 7): a short "Bundles sold" table comes first;
// a bundle's items count under their own products below (what to send the
// supplier), at no amount of their own.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDownTrayIcon, ArrowLeftIcon, ChartBarIcon, GiftIcon, PrinterIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { useFilterParams, useRememberedHref } from '@/hooks/useFilterParams'
import { formatCents } from '@/lib/paymentField'
import { can } from '@/lib/permissions'
import {
  ORDERS_PATH,
  RANGE_PRESETS,
  groupItemTotals,
  isRangePreset,
  itemTotalsCsvName,
  presetRange,
  productEditorHref,
  rangeLabel,
  rangeProblem,
  schoolToday,
  type RangePreset,
} from '@/lib/shopOrders'
import { bundlesSold, bundlesSoldTotals } from '@/lib/shopBundles'
import { downloadItemTotalsCsv, getItemTotals } from '@/services/shopOrdersService'
import type { ItemTotals } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { shopCard } from '../shopUi'
import PrintShell from './PrintShell'
import { Placeholder } from './ordersUi'

const dateInput =
  'min-h-11 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500 sm:min-h-0'

export default function ShopItemTotals() {
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  const ready = !!user.id && can(user, 'shop')
  const backHref = useRememberedHref(ORDERS_PATH)
  const filters = useFilterParams()

  const today = schoolToday()
  const rangeParam = filters.get('range', '30days')
  const preset: RangePreset = isRangePreset(rangeParam) ? rangeParam : '30days'
  const fallback = presetRange('30days', today)
  const range = preset === 'custom' ? { from: filters.get('from', fallback.from), to: filters.get('to', fallback.to) } : presetRange(preset, today)
  const problem = rangeProblem(range.from, range.to)
  const key = `${range.from}|${range.to}`

  const [data, setData] = useState<{ key: string; totals: ItemTotals } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (!ready || problem) return
    let live = true
    const [from, to] = key.split('|')
    getItemTotals({ from, to })
      .then((res) => { if (live) { setData({ key, totals: res.data }); setError(null) } })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load the totals')) })
    return () => { live = false }
  }, [ready, key, problem, tick])

  const choose = (p: RangePreset) => {
    if (p === 'custom') filters.setParams({ range: 'custom', from: range.from, to: range.to })
    else filters.setParams({ range: p === '30days' ? null : p, from: null, to: null })
  }

  const download = async () => {
    if (downloading || problem) return
    setDownloading(true)
    try {
      await downloadItemTotalsCsv(range, itemTotalsCsvName(range.from, range.to))
    } catch (err) {
      notify(errorMessage(err, 'Could not download the totals'), 'error')
    } finally {
      setDownloading(false)
    }
  }

  const totals = data?.totals ?? null
  const stale = !data || data.key !== key
  const groups = totals ? groupItemTotals(totals.items) : []
  const bundles = bundlesSold(totals)
  const label = rangeLabel(range.from, range.to, today)

  const toolbar = (
    <>
      <Link href={backHref} className="-mb-2 inline-flex items-center gap-1.5 self-start rounded text-sm font-medium text-cyan-700 hover:text-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
        <ArrowLeftIcon className="h-4 w-4" /> Orders
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <ChartBarIcon className="h-7 w-7 text-cyan-500" />
            Totals by item
          </h1>
          <p className="mt-1 text-slate-500">How many of each size were ordered: what to send the supplier. Cancelled orders don’t count.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button variant="secondary" onClick={() => void download()} loading={downloading} disabled={Boolean(problem) || !totals} className="min-h-11 sm:min-h-0">
            {!downloading && <ArrowDownTrayIcon className="h-4 w-4" />}Download CSV
          </Button>
          <Button variant="secondary" onClick={() => window.print()} disabled={!totals || stale} className="min-h-11 sm:min-h-0">
            <PrinterIcon className="h-4 w-4" />Print
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Dates">
          {RANGE_PRESETS.map((r) => (
            <button
              key={r.preset}
              type="button"
              onClick={() => choose(r.preset)}
              aria-pressed={preset === r.preset}
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-medium transition-colors sm:min-h-9 ${preset === r.preset ? 'border-cyan-300 bg-cyan-50 text-cyan-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
            >
              {r.label}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <label className="sr-only" htmlFor="totals-from">From</label>
            <input id="totals-from" type="date" value={range.from} max={today} onChange={(e) => filters.setParams({ from: e.target.value })} className={dateInput} />
            <span>to</span>
            <label className="sr-only" htmlFor="totals-to">To</label>
            <input id="totals-to" type="date" value={range.to} max={today} onChange={(e) => filters.setParams({ to: e.target.value })} className={dateInput} />
          </div>
        )}
      </div>
      {problem && <p role="alert" className="text-sm font-medium text-rose-600">{problem}</p>}
    </>
  )

  const body = () => {
    if (error && !data) {
      return (
        <div className={`${shopCard} p-6`}>
          <p role="alert" className="text-sm text-rose-600">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => setTick((t) => t + 1)}>Try again</Button>
        </div>
      )
    }
    if (!totals) {
      return (
        <div className={`${shopCard} space-y-3 p-5`} aria-busy="true" aria-label="Loading the totals">
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="flex justify-between gap-4"><Placeholder className="h-4 w-48" /><Placeholder className="h-4 w-24" /></div>)}
        </div>
      )
    }
    return (
      <>
      {bundles.length > 0 && <BundlesSold rows={bundles} stale={stale} />}
      <section className={`${shopCard} overflow-hidden transition-opacity duration-150 motion-reduce:transition-none print:rounded-none print:border-0 print:shadow-none ${stale ? 'opacity-50' : ''}`} aria-busy={stale} aria-label="Totals by item">
        <header className="border-b border-slate-100 px-5 py-3 print:px-0">
          <p className="font-semibold text-slate-900">Orders from {label}</p>
          <p className="hidden text-sm text-slate-500 print:block">Totals by item · cancelled orders don’t count</p>
        </header>
        {groups.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">No orders in these dates.</p>
        ) : (
          <>
            <table className="hidden w-full text-sm md:table print:table">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 print:bg-white">
                  <th className="px-5 py-3 print:px-0">Item</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3 text-right">Ordered</th>
                  <th className="px-4 py-3 text-right">Handed over</th>
                  <th className="px-4 py-3 text-right">Still to hand over</th>
                  <th className="px-5 py-3 text-right print:px-0">Amount</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) =>
                  g.rows.map((r, i) => (
                    <tr key={`${g.key}-${r.variantId ?? r.sizeLabel ?? i}`} className={`${i === 0 ? 'border-t border-slate-100' : ''} break-inside-avoid`}>
                      <td className="px-5 py-2 font-medium text-slate-900 print:px-0">
                        {i === 0 && (g.productId ? <Link href={productEditorHref(g.productId)} className="hover:text-cyan-700">{g.name}</Link> : g.name)}
                      </td>
                      <td className="px-4 py-2 text-slate-700">{r.sizeLabel ?? '—'}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-900">{r.ordered}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-700">{r.handedOver}</td>
                      <td className={`px-4 py-2 text-right tabular-nums ${r.toHandOver > 0 ? 'font-semibold text-amber-800' : 'text-slate-400'}`}>{r.toHandOver}</td>
                      <td className="px-5 py-2 text-right tabular-nums text-slate-900 print:px-0">{formatCents(r.amountCents)}</td>
                    </tr>
                  )),
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 font-semibold text-slate-900">
                  <td className="px-5 py-3 print:px-0" colSpan={2}>Total</td>
                  <td className="px-4 py-3 text-right tabular-nums">{totals.totals.ordered}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{totals.totals.handedOver}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{totals.totals.toHandOver}</td>
                  <td className="px-5 py-3 text-right tabular-nums print:px-0">{formatCents(totals.totals.amountCents)}</td>
                </tr>
              </tfoot>
            </table>

            <ul className="divide-y divide-slate-100 md:hidden print:hidden">
              {groups.map((g) => (
                <li key={g.key} className="px-4 py-3">
                  <p className="font-medium text-slate-900">{g.productId ? <Link href={productEditorHref(g.productId)} className="hover:text-cyan-700">{g.name}</Link> : g.name}</p>
                  <ul className="mt-1.5 space-y-1.5">
                    {g.rows.map((r, i) => (
                      <li key={r.variantId ?? r.sizeLabel ?? i} className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0">
                          <span className="font-medium text-slate-800">{r.sizeLabel ?? 'One size'}</span>
                          <span className="block text-xs text-slate-500">
                            {r.ordered} ordered · {r.handedOver} handed over{r.toHandOver > 0 && <span className="font-semibold text-amber-800"> · {r.toHandOver} to go</span>}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums text-slate-900">{formatCents(r.amountCents)}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
              <li className="flex items-baseline justify-between gap-3 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900">
                <span>Total · {totals.totals.ordered} ordered, {totals.totals.toHandOver} to go</span>
                <span className="tabular-nums">{formatCents(totals.totals.amountCents)}</span>
              </li>
            </ul>
          </>
        )}
        {bundles.length > 0 && groups.length > 0 && <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500 print:px-0">A bundle’s items are counted under their own products, at no amount of their own: the bundle’s price is in Bundles sold.</p>}
      </section>
      </>
    )
  }

  return (
    <PrintShell toolbar={toolbar} width="max-w-5xl">
      {body()}
    </PrintShell>
  )
}

/** "Bundles sold": how many of each bundle, and their amount, above the items. */
function BundlesSold({ rows, stale }: { rows: ReturnType<typeof bundlesSold>; stale: boolean }) {
  const sum = bundlesSoldTotals(rows)
  return (
    <section className={`${shopCard} overflow-hidden border-amber-200 transition-opacity duration-150 motion-reduce:transition-none print:mb-6 print:rounded-none print:border-0 print:shadow-none ${stale ? 'opacity-50' : ''}`} aria-labelledby="bundles-sold">
      <h2 id="bundles-sold" className="flex items-center gap-2 border-b border-amber-100 bg-amber-50/50 px-5 py-3 font-semibold text-slate-900 print:bg-white print:px-0">
        <GiftIcon className="h-5 w-5 text-amber-500" aria-hidden="true" />
        Bundles sold
      </h2>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
            <th className="px-5 py-2.5 print:px-0">Bundle</th>
            <th className="px-4 py-2.5 text-right">Sold</th>
            <th className="px-5 py-2.5 text-right print:px-0">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.productId ?? `${r.name}-${i}`} className="border-t border-slate-100 first:border-t-0">
              <td className="px-5 py-2 font-medium text-slate-900 print:px-0">{r.productId ? <Link href={productEditorHref(r.productId)} className="hover:text-cyan-700">{r.name}</Link> : r.name}</td>
              <td className="px-4 py-2 text-right tabular-nums text-slate-900">{r.ordered}</td>
              <td className="px-5 py-2 text-right tabular-nums text-slate-900 print:px-0">{formatCents(r.amountCents)}</td>
            </tr>
          ))}
        </tbody>
        {rows.length > 1 && (
          <tfoot>
            <tr className="border-t-2 border-slate-200 font-semibold text-slate-900">
              <td className="px-5 py-2.5 print:px-0">All bundles</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{sum.ordered}</td>
              <td className="px-5 py-2.5 text-right tabular-nums print:px-0">{formatCents(sum.amountCents)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </section>
  )
}
