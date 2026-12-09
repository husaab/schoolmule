'use client'

// New order's product picker: a search, then every product the counter can
// sell with its sizes as buttons. A tap adds one; the button shows how many
// are in the order and what's left in stock (the office sees the real
// count). A sold-out size can't be tapped; nor can one with all its stock in
// the order already.

import React, { useState } from 'react'
import Link from 'next/link'
import { MagnifyingGlassIcon, TagIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import { counterProductMatches, quantityIn, sizeButtonState, type CounterItem, type CounterProduct, type CounterSize } from '@/lib/shopCounter'
import { Chip, ProductThumb, shopCard } from '../shopUi'
import { Placeholder } from '../orders/ordersUi'

export default function CounterPicker({
  products,
  items,
  lowAt,
  full,
  onAdd,
}: {
  /** Null while they load. */
  products: CounterProduct[] | null
  items: CounterItem[]
  lowAt: number
  /** The order has as many different items as it can: only sizes already in it can be added to. */
  full: boolean
  onAdd: (size: CounterSize) => void
}) {
  const [query, setQuery] = useState('')
  const shown = (products ?? []).filter((p) => counterProductMatches(p, query))

  // A size's own price shows only when it isn't the product's lowest (the range is beside the name).
  const sizeButton = (p: CounterProduct, s: CounterSize, lowest: number) => {
    const inOrder = quantityIn(items, s.variantId)
    const state = sizeButtonState(s, inOrder, lowAt)
    const blocked = !state.canAdd || (full && inOrder === 0)
    const extra = [s.priceCents === lowest ? null : formatCents(s.priceCents), state.note].filter(Boolean).join(' · ')
    return (
      <button
        key={s.variantId}
        type="button"
        onClick={() => onAdd(s)}
        disabled={blocked}
        aria-label={`Add ${p.name}${p.hasSizes ? `, ${s.label}` : ''}${extra ? ` (${extra})` : ''}${inOrder ? `, ${inOrder} in the order` : ''}`}
        className={`relative inline-flex min-h-12 min-w-[4.75rem] cursor-pointer flex-col items-center justify-center rounded-xl border px-3 py-1.5 text-sm transition duration-150 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100 ${
          state.tone === 'out'
            ? 'border-dashed border-slate-200 bg-slate-50 text-slate-400'
            : inOrder > 0
              ? 'border-cyan-400 bg-cyan-50 text-cyan-900 ring-1 ring-cyan-300 hover:bg-cyan-100/70'
              : 'border-slate-200 bg-white text-slate-800 hover:border-cyan-300 hover:bg-cyan-50/40'
        } ${blocked && state.tone !== 'out' ? 'opacity-60' : ''}`}
      >
        <span className="font-semibold leading-tight">{p.hasSizes ? s.label : 'Add'}</span>
        {extra && <span className={`mt-0.5 text-[11px] leading-tight ${state.tone === 'low' ? 'font-medium text-amber-700' : state.tone === 'out' ? '' : 'text-slate-500'}`}>{extra}</span>}
        {inOrder > 0 && (
          <span
            key={inOrder}
            className="absolute -right-2 -top-2 min-w-6 rounded-full bg-cyan-600 px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums text-white shadow-sm transition duration-200 starting:scale-125 motion-reduce:transition-none"
            aria-hidden="true"
          >
            {inOrder}
          </span>
        )}
      </button>
    )
  }

  return (
    <section className={`${shopCard} flex flex-col lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)]`} aria-labelledby="counter-products">
      <div className="space-y-3 border-b border-slate-100 p-4">
        <h2 id="counter-products" className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <TagIcon className="h-5 w-5 text-cyan-500" aria-hidden="true" />
          What they’re buying
        </h2>
        <div className="relative">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a product or size"
            aria-label="Find a product or size"
            className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-10 text-base focus:outline-none focus:ring-2 focus:ring-cyan-500 sm:text-sm"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear the search" className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600">
              <XMarkIcon className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {!products ? (
          <ul className="divide-y divide-slate-100" aria-busy="true" aria-label="Loading the products">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="flex gap-3 px-4 py-4">
                <Placeholder className="h-11 w-11 rounded-xl" />
                <div className="flex-1 space-y-2.5">
                  <Placeholder className="h-4 w-48" />
                  <div className="flex gap-2">{[0, 1, 2].map((j) => <Placeholder key={j} className="h-12 w-20 rounded-xl" />)}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : products.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="font-medium text-slate-900">Nothing to sell yet</p>
            <p className="mt-1 text-sm text-slate-500">Put a product on sale, or give a draft a price, and it shows here.</p>
            <Link href="/admin-panel/shop/products" className="mt-3 inline-block text-sm font-medium text-cyan-700 hover:underline">Go to Products</Link>
          </div>
        ) : shown.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500">Nothing matches “{query.trim()}”.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((p) => {
              const lowest = Math.min(...p.sizes.map((s) => s.priceCents))
              return (
                <li key={p.productId} className="px-4 py-3.5">
                  <div className="flex items-start gap-3">
                    <ProductThumb url={p.thumbUrl} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <p className="min-w-0 break-words font-medium leading-snug text-slate-900">
                          {p.name}
                          {p.draft && <Chip label="Draft" tone="neutral" className="ml-1.5 align-middle" />}
                        </p>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">{p.priceLabel}</span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-2.5">{p.sizes.map((s) => sizeButton(p, s, lowest))}</div>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
