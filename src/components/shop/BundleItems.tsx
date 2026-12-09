'use client'

// The bundle editor's "What's in it" (slice 7), in place of an ordinary
// product's options and stock: each item as a row (its photo, its name with
// a link to open it, its status, how many with a stepper, what the family
// will choose, a stock note, move up / down, remove), and "Add an item", a
// search over the school's products (bundles and archived ones left out).
// A bundle has no stock of its own: a line under the items says where it
// comes from, with a link to Stock.
//
// Everything here edits the draft; the editor's Save sends it.

import React, { useState } from 'react'
import Link from 'next/link'
import { CheckIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, PlusIcon, TrashIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { LOW_STOCK_MAX } from '@/lib/shop'
import {
  BUNDLE_ITEMS_MAX,
  ITEM_QUANTITY_MAX,
  ITEM_QUANTITY_MIN,
  STOCK_FROM_ITEMS,
  addBundleItem,
  itemChoiceLine,
  itemChoices,
  itemCountLabel,
  itemStockLine,
  moveBundleItem,
  productFactsOf,
  removeBundleItem,
  setBundleItemQuantity,
  stockLineTone,
  type BundleItemDraft,
  type ItemsDraft,
} from '@/lib/shopBundles'
import { productEditorHref } from '@/lib/shopOrders'
import type { ShopProduct } from '@/services/types/shop'
import { QuantityStepper } from './storefront/storefrontUi'
import { ErrorBanner, MoveButtons, ProductThumb, StatusChip } from './shopUi'

const STOCK_HREF = '/admin-panel/shop/stock'

interface Props {
  draft: ItemsDraft
  onChange: (next: ItemsDraft) => void
  /** The bundle itself, never offered as its own item. */
  bundleId: string
  /** The school's products, to add from and to read each item's stock; null while they load. */
  products: ShopProduct[] | null
  /** Shown once a save has been tried. */
  problem: string | null
  /** The server refused the items. */
  serverError: string | null
  disabled: boolean
  lowAt?: number
}

const STOCK_TONE = {
  out: 'text-rose-700',
  low: 'text-amber-700',
} as const

export default function BundleItems({ draft, onChange, bundleId, products, problem, serverError, disabled, lowAt = LOW_STOCK_MAX }: Props) {
  const [adding, setAdding] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const count = draft.items.length
  const full = count >= BUNDLE_ITEMS_MAX

  const add = (p: ShopProduct) => {
    const res = addBundleItem(draft, p, lowAt)
    setRefused(res.refused)
    if (!res.refused) onChange(res.draft)
  }

  // An item's stock note, judged for how many of it the bundle holds: read again here when its product is known.
  const stockFor = (i: BundleItemDraft) => {
    const p = products?.find((x) => x.productId === i.productId)
    return p ? itemStockLine(p, i.quantity, lowAt) : i.stockLine
  }

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-3">
      <legend className="sr-only">What’s in it</legend>

      {count === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-cyan-200 bg-cyan-50/40 px-5 py-6 text-center">
          <p className="font-medium text-slate-900">Nothing in it yet</p>
          <p className="mt-0.5 text-sm text-slate-600">Add the products that go in it. Families choose each one’s size.</p>
        </div>
      ) : (
        <ol className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200" aria-label="Items">
          {draft.items.map((i, n) => (
            <ItemRow
              key={i.key}
              item={i}
              stockLine={stockFor(i)}
              first={n === 0}
              last={n === count - 1}
              onQuantity={(q) => onChange(setBundleItemQuantity(draft, i.key, q))}
              onMove={(d) => onChange(moveBundleItem(draft, i.key, d))}
              onRemove={() => { setRefused(null); onChange(removeBundleItem(draft, i.key)) }}
            />
          ))}
        </ol>
      )}

      {problem && <ErrorBanner message={problem} />}
      <ErrorBanner message={serverError} />

      {adding ? (
        <ItemPicker
          draft={draft}
          bundleId={bundleId}
          products={products}
          full={full}
          refused={refused}
          onAdd={add}
          onClose={() => { setAdding(false); setRefused(null) }}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setAdding(true)}
            disabled={full}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 px-4 text-sm font-semibold text-cyan-800 transition duration-150 hover:bg-cyan-100 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none sm:min-h-10"
          >
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            Add an item
          </button>
          <span className="text-xs text-slate-500">{full ? `A bundle can have up to ${BUNDLE_ITEMS_MAX} items.` : count > 0 ? itemCountLabel(count) : null}</span>
        </div>
      )}

      <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
        {STOCK_FROM_ITEMS} <Link href={STOCK_HREF} className="font-medium text-cyan-700 hover:underline">See Stock</Link>
      </p>
    </fieldset>
  )
}

function ItemRow({ item, stockLine, first, last, onQuantity, onMove, onRemove }: {
  item: BundleItemDraft
  stockLine: string
  first: boolean
  last: boolean
  onQuantity: (n: number) => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}) {
  const tone = stockLineTone(stockLine)
  const archived = item.status === 'archived'
  const nothing = item.combinations === 0
  return (
    <li className={`flex flex-col gap-3 p-3.5 transition-colors duration-150 motion-reduce:transition-none sm:flex-row sm:items-center sm:gap-4 ${archived || nothing ? 'bg-amber-50/60' : 'bg-white'}`}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <ProductThumb url={item.thumbUrl} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link href={productEditorHref(item.productId)} className="min-w-0 break-words font-medium text-slate-900 hover:text-cyan-700" title={`Open ${item.name}`}>
              {item.name}
            </Link>
            <StatusChip product={{ status: item.status, orderBy: null, orderingClosed: false }} />
            {!item.itemId && <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-[11px] font-medium text-cyan-700 ring-1 ring-inset ring-cyan-200">New</span>}
          </div>
          <p className="mt-0.5 text-xs text-slate-600">{itemChoiceLine(item)}</p>
          {stockLine && <p className={`text-xs font-medium ${tone ? STOCK_TONE[tone] : 'text-slate-500'}`}>{stockLine}</p>}
          {(archived || nothing) && (
            <p className="mt-1 flex items-start gap-1.5 text-xs font-medium text-amber-800">
              <ExclamationTriangleIcon className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
              {archived ? 'Archived. Restore it, or take it out of the bundle.' : 'Nothing of it can be chosen: every size is hidden.'}
            </p>
          )}
        </div>
      </div>
      <div className="flex min-w-0 items-center justify-between gap-1 sm:justify-end">
        <label className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <span className="sm:sr-only">How many</span>
          <QuantityStepper compact value={item.quantity} min={ITEM_QUANTITY_MIN} max={ITEM_QUANTITY_MAX} onChange={onQuantity} name={item.name} />
        </label>
        <span className="flex items-center">
          <MoveButtons name={item.name} onMove={onMove} canUp={!first} canDown={!last} />
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Take ${item.name} out`}
            title="Take it out"
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 sm:h-8 sm:w-8"
          >
            <TrashIcon className="h-4 w-4" />
          </button>
        </span>
      </div>
    </li>
  )
}

/** "Add an item": the school's products, searched by name, one tap each. */
function ItemPicker({ draft, bundleId, products, full, refused, onAdd, onClose }: {
  draft: ItemsDraft
  bundleId: string
  products: ShopProduct[] | null
  full: boolean
  refused: string | null
  onAdd: (p: ShopProduct) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const choices = products ? itemChoices(products, draft, bundleId, query) : null

  return (
    <section
      aria-label="Add an item"
      className="space-y-2.5 rounded-2xl border border-cyan-200 bg-white p-3 shadow-sm transition duration-200 starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none"
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose() } }}
    >
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a product to add"
            aria-label="Find a product to add"
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-base focus:outline-none focus:ring-2 focus:ring-cyan-500 sm:h-10 sm:text-sm"
          />
        </div>
        <button type="button" onClick={onClose} className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 sm:min-h-10">
          <XMarkIcon className="h-4 w-4" aria-hidden="true" />Done
        </button>
      </div>
      {refused && <p role="alert" className="px-1 text-sm font-medium text-rose-600">{refused}</p>}
      {!choices ? (
        <ul className="space-y-2" aria-busy="true" aria-label="Loading your products">
          {[0, 1, 2].map((i) => <li key={i} className="h-12 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" />)}
        </ul>
      ) : choices.length === 0 ? (
        <p className="px-1 py-4 text-center text-sm text-slate-500">
          {query.trim() ? `Nothing matches “${query.trim()}”.` : 'No products to add yet. Make a product first; then it can go in a bundle.'}
        </p>
      ) : (
        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-xl border border-slate-100">
          {choices.map(({ product: p, added }) => (
            <li key={p.productId}>
              <button
                type="button"
                onClick={() => onAdd(p)}
                disabled={added || full}
                aria-label={added ? `${p.name} is in the bundle` : `Add ${p.name}`}
                className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors duration-150 hover:bg-cyan-50/60 focus:outline-none focus-visible:bg-cyan-50 disabled:cursor-default disabled:hover:bg-transparent motion-reduce:transition-none"
              >
                <ProductThumb url={p.images[0]?.thumbUrl} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{p.name}</span>
                  <span className="block truncate text-xs text-slate-500">{productFactsOf(p)}{p.status === 'draft' ? ' · Draft' : ''}</span>
                </span>
                {added ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700"><CheckIcon className="h-4 w-4" aria-hidden="true" />In the bundle</span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800 ring-1 ring-inset ring-cyan-200"><PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />Add</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="px-1 text-xs text-slate-500">A product doesn’t have to be on sale by itself to go in a bundle.</p>
    </section>
  )
}
