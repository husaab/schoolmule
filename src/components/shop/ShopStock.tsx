'use client'

// Shop → Stock: every size (or combination: "Youth M / Navy") of the
// products that aren't archived, with how many are left or "Not counted",
// low and sold-out ones called out. When there are many, a product filter
// narrows it to one product. Adjust records a delivery, a count or a
// correction; History says why a number changed and who changed it.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { AdjustmentsHorizontalIcon, ArchiveBoxIcon, ClockIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import EmptyState from '@/components/ui/EmptyState'
import { Button } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { can } from '@/lib/permissions'
import { STOCK_FILTER_FROM, filterStockRows, lowMark, stockCounts, stockLabel, stockProducts, stockRowName, stockToneAt } from '@/lib/shop'
import { listShopStock } from '@/services/shopService'
import type { StockRow } from '@/services/types/shop'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useShopOrdersStore } from '@/store/useShopOrdersStore'
import { useUserStore } from '@/store/useUserStore'
import { StockAdjustModal, StockHistoryModal } from './StockModals'
import { Chip, ProductThumb, ShopPage, SmallSpinner, shopCard } from './shopUi'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'

function StockCell({ qty, lowAt }: { qty: number | null; lowAt: number }) {
  const tone = stockToneAt(qty, lowAt)
  if (tone === 'none') return <span className="text-slate-400">Not counted</span>
  if (tone === 'out') return <Chip label="Sold out" tone="bad" />
  if (tone === 'low') return <Chip label={stockLabel(qty)} tone="warn" />
  return <span className="tabular-nums text-slate-800">{qty}</span>
}

const actionButton =
  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'

export default function ShopStock() {
  const user = useUserStore((s) => s.user)
  const notify = useNotificationStore((s) => s.showNotification)
  const ready = !!user.id && can(user, 'shop')
  // The school's low mark (Shop settings), from the shop's summary.
  const loadSummary = useShopOrdersStore((s) => s.load)
  const lowAt = lowMark(useShopOrdersStore((s) => s.lowStockAt))
  useEffect(() => { if (ready) void loadSummary() }, [ready, loadSummary])

  const [rows, setRows] = useState<StockRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [query, setQuery] = useState('')
  const [attention, setAttention] = useState(false)
  const [productId, setProductId] = useState<string>('')
  const [adjusting, setAdjusting] = useState<StockRow | null>(null)
  const [history, setHistory] = useState<StockRow | null>(null)

  useEffect(() => {
    if (!ready) return
    let live = true
    listShopStock()
      .then((res) => { if (live) { setRows(res.data); setError(null) } })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load the stock')) })
    return () => { live = false }
  }, [ready, tick])

  const counts = stockCounts(rows ?? [], lowAt)
  const products = stockProducts(rows ?? [])
  const offerFilter = (rows?.length ?? 0) > STOCK_FILTER_FROM && products.length > 1
  // A product no longer listed shows everything.
  const onlyProduct = offerFilter && products.some((p) => p.productId === productId) ? productId : null
  const shown = filterStockRows(rows ?? [], { q: query, attention, lowAt, productId: onlyProduct })

  const adjusted = (row: StockRow) => {
    setRows((list) => (list ? list.map((r) => (r.variantId === row.variantId ? row : r)) : list))
    setAdjusting(null)
    notify(`${stockRowName(row)}: ${row.stockQty === null ? 'not counted now' : `${row.stockQty} in stock`}`, 'success')
  }

  const actions = (r: StockRow) => (
    <div className="flex items-center justify-end gap-1">
      <button type="button" onClick={() => setAdjusting(r)} className={`${actionButton} text-cyan-700 hover:bg-cyan-50`} aria-label={`Adjust ${stockRowName(r)}`}>
        <AdjustmentsHorizontalIcon className="h-4 w-4" />Adjust
      </button>
      <button type="button" onClick={() => setHistory(r)} className={`${actionButton} text-slate-600 hover:bg-slate-100`} aria-label={`History of ${stockRowName(r)}`}>
        <ClockIcon className="h-4 w-4" />History
      </button>
    </div>
  )

  const itemCell = (r: StockRow) => (
    <div className="flex min-w-0 items-center gap-3">
      <ProductThumb url={r.thumbUrl} size="sm" />
      <div className="min-w-0">
        {/* A long product name gives way; the size (or "Youth M / Navy") always shows, on its own line on a phone. */}
        <Link href={`/admin-panel/shop/products/${encodeURIComponent(r.productId)}`} className="block min-w-0 font-medium text-slate-900 hover:text-cyan-700 md:flex" title={stockRowName(r)}>
          <span className="block min-w-0 truncate">{r.productName}</span>
          {r.hasSizes && (
            <span className="block break-words text-sm font-normal text-slate-600 md:max-w-[60%] md:shrink-0 md:truncate md:font-medium md:text-inherit">
              <span className="hidden md:inline">&nbsp;·&nbsp;</span>{r.label}
            </span>
          )}
        </Link>
        {(r.productStatus === 'draft' || r.hidden) && (
          <div className="mt-0.5 flex gap-1">
            {r.productStatus === 'draft' && <Chip label="Draft" tone="neutral" />}
            {r.hidden && <Chip label="Hidden" tone="muted" />}
          </div>
        )}
      </div>
    </div>
  )

  const renderBody = () => {
    if (error && !rows) {
      return (
        <div className={`${shopCard} p-6`}>
          <p role="alert" className="text-sm text-rose-600">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => setTick((t) => t + 1)}>Try again</Button>
        </div>
      )
    }
    if (!rows) return <div className={shopCard}><SmallSpinner /></div>
    if (rows.length === 0) {
      return (
        <div className={shopCard}>
          <EmptyState
            icon={ArchiveBoxIcon}
            className="py-14"
            title="Nothing to count yet"
            description="Every size of your products shows here once you’ve made a product. Archived products don’t."
            action={<Link href="/admin-panel/shop/products" className="text-sm font-medium text-cyan-700 hover:underline">Go to Products</Link>}
          />
        </div>
      )
    }
    return (
      <div className={`${shopCard} overflow-hidden`}>
        {shown.length === 0 ? (
          <EmptyState icon={MagnifyingGlassIcon} title="Nothing matches" description={attention ? 'Nothing here is low or sold out.' : 'Try another word.'} />
        ) : (
          <>
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Item</th>
                  <th className="px-4 py-3">In stock</th>
                  <th className="px-4 py-3"><span className="sr-only">Adjust and history</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.variantId} className="border-b border-slate-50 last:border-0 hover:bg-cyan-50/20">
                    <td className="max-w-[420px] px-5 py-2.5">{itemCell(r)}</td>
                    <td className="whitespace-nowrap px-4 py-2.5"><StockCell qty={r.stockQty} lowAt={lowAt} /></td>
                    <td className="px-3 py-2">{actions(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-slate-100 md:hidden">
              {shown.map((r) => (
                <li key={r.variantId} className="space-y-2 px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    {itemCell(r)}
                    <span className="shrink-0 pt-1 text-sm"><StockCell qty={r.stockQty} lowAt={lowAt} /></span>
                  </div>
                  {actions(r)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    )
  }

  return (
    <ShopPage width="max-w-5xl">
      <AdminBackLink className="-mb-2 self-start" />
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <ArchiveBoxIcon className="h-7 w-7 text-cyan-500" />
          Stock
        </h1>
        <p className="mt-1 text-slate-500">Count it, correct it, and see why it changed. A size left empty in its product isn’t counted: it’s always available.</p>
      </div>

      {rows && rows.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {counts.soldOut + counts.low === 0 ? (
              <span className="text-slate-500">Nothing on sale is low or sold out.</span>
            ) : (
              <>
                {counts.soldOut > 0 && <Chip label={`${counts.soldOut} sold out`} tone="bad" />}
                {counts.low > 0 && <Chip label={`${counts.low} running low`} tone="warn" />}
                <span className="text-xs text-slate-500">on sale now</span>
              </>
            )}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {offerFilter && (
              <select
                value={onlyProduct ?? ''}
                onChange={(e) => setProductId(e.target.value)}
                aria-label="Show one product"
                className="rounded-xl border border-slate-200 bg-white py-2 pl-3 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500 sm:max-w-[14rem]"
              >
                <option value="">All products</option>
                {products.map((p) => <option key={p.productId} value={p.productId}>{p.name} ({p.count})</option>)}
              </select>
            )}
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={attention} onChange={(e) => setAttention(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500" />
              Only low and sold out
            </label>
            <div className="relative sm:w-60">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products, sizes, colours"
                aria-label="Search stock"
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
          </div>
        </div>
      )}

      {renderBody()}

      <StockAdjustModal row={adjusting} onClose={() => setAdjusting(null)} onAdjusted={adjusted} />
      <StockHistoryModal row={history} onClose={() => setHistory(null)} />
    </ShopPage>
  )
}
