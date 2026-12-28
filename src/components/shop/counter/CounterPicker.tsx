'use client'

// New order's product picker: a search, then every product the counter can
// sell with its sizes as buttons. A tap adds one; the button shows how many
// are in the order and what's left in stock (the office sees the real
// count). A sold-out size can't be tapped; nor can one with all its stock in
// the order already. A product with two or more options (slice 6) is chosen
// by them instead (a row of chips per option, then Add), and a product for
// certain grades or with a limit says so: the counter isn't held to it, but
// can say no. A bundle (slice 7) opens its items to choose each one (the same
// chips), then adds the bundle; its stock is its items'.

import React, { useState } from 'react'
import Link from 'next/link'
import { CheckIcon, ChevronDownIcon, MagnifyingGlassIcon, PlusIcon, TagIcon, UserGroupIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import { chooseLabel } from '@/lib/shop'
import { choiceState, chosenVariant, firstUnchosen, pickChoice, startingChoices, type Choices } from '@/lib/shopOptions'
import { bundleSubtitle, savingLabel } from '@/lib/shopBundles'
import {
  bundleRoomAtCounter,
  counterBundleChoices,
  counterItemSize,
  counterProductMatches,
  itemSizeState,
  piecesInOrder,
  quantityIn,
  sizeButtonState,
  type CounterBundleItem,
  type CounterItem,
  type CounterProduct,
  type CounterSize,
} from '@/lib/shopCounter'
import type { BundleChoice } from '@/services/types/shop'
import OptionChips from '../OptionChips'
import { BundleChip, Chip, ProductThumb, shopCard } from '../shopUi'
import { Placeholder } from '../orders/ordersUi'

export default function CounterPicker({
  products,
  items,
  lowAt,
  full,
  onAdd,
  onAddBundle,
}: {
  /** Null while they load. */
  products: CounterProduct[] | null
  items: CounterItem[]
  lowAt: number
  /** The order has as many different items as it can: only sizes already in it can be added to. */
  full: boolean
  onAdd: (size: CounterSize) => void
  /** A bundle, its items chosen. */
  onAddBundle: (bundle: CounterProduct, choices: BundleChoice[]) => void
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
            className="absolute -right-2 -top-2 min-w-6 rounded-full bg-accent px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums text-white shadow-sm transition duration-200 starting:scale-125 motion-reduce:transition-none"
            aria-hidden="true"
          >
            {inOrder}
          </span>
        )}
      </button>
    )
  }

  return (
    <section className={`${shopCard} flex flex-col lg:sticky lg:top-[calc(var(--page-bar)+1rem)] lg:max-h-[calc(100vh-7.5rem)]`} aria-labelledby="counter-products">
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
                          {p.kind === 'bundle' && <BundleChip className="ml-1.5 align-middle" />}
                          {p.draft && <Chip label="Draft" tone="neutral" className="ml-1.5 align-middle" />}
                        </p>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-700">{p.priceLabel}</span>
                      </div>
                      {p.limitLine && (
                        <p className="mt-1 flex items-center gap-1 text-xs font-medium text-teal-700">
                          <UserGroupIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {p.limitLine}
                        </p>
                      )}
                      {p.kind === 'bundle' ? (
                        <ByItems product={p} products={products} items={items} lowAt={lowAt} full={full} onAdd={onAddBundle} />
                      ) : p.options.length >= 2 ? (
                        <ByOptions product={p} items={items} lowAt={lowAt} full={full} onAdd={onAdd} />
                      ) : (
                        <div className="mt-2.5 flex flex-wrap gap-2.5">{p.sizes.map((s) => sizeButton(p, s, lowest))}</div>
                      )}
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

/** A product with two or more options: a row of chips per option, then one button that adds the combination chosen. */
function ByOptions({ product: p, items, lowAt, full, onAdd }: { product: CounterProduct; items: CounterItem[]; lowAt: number; full: boolean; onAdd: (size: CounterSize) => void }) {
  const canAdd = (s: CounterSize) => sizeButtonState(s, quantityIn(items, s.variantId), lowAt).canAdd
  const soldOut = (s: CounterSize) => s.stockQty != null && s.stockQty <= 0
  const [choices, setChoices] = useState<Choices>(() => startingChoices(p.options, p.sizes, canAdd))
  const size = chosenVariant(p.sizes, choices)
  const inOrder = size ? quantityIn(items, size.variantId) : 0
  const state = size ? sizeButtonState(size, inOrder, lowAt) : null
  const next = firstUnchosen(choices)
  const blocked = !size || !state?.canAdd || (full && inOrder === 0)
  return (
    <div className="mt-2.5 space-y-2.5">
      <OptionChips
        idPrefix={`counter-${p.productId}`}
        options={p.options}
        choices={choices}
        state={(i, value) => choiceState(p.sizes, choices, i, value, canAdd, soldOut)}
        onPick={(i, value) => setChoices(pickChoice(p.sizes, choices, i, value, canAdd))}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => size && onAdd(size)}
          disabled={blocked}
          aria-label={size ? `Add ${p.name}, ${size.label}${state?.note ? ` (${state.note})` : ''}${inOrder ? `, ${inOrder} in the order` : ''}` : undefined}
          className="relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3.5 text-sm font-semibold text-cyan-900 transition duration-150 hover:bg-cyan-100 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 disabled:active:scale-100 motion-reduce:transition-none"
        >
          <PlusIcon className="h-4 w-4" aria-hidden="true" />
          {size ? `Add ${size.label}` : next >= 0 ? chooseLabel(p.options[next].name) : 'Not on sale'}
          {inOrder > 0 && (
            <span key={inOrder} className="absolute -right-2 -top-2 min-w-6 rounded-full bg-accent px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums text-white shadow-sm transition duration-200 starting:scale-125 motion-reduce:transition-none" aria-hidden="true">
              {inOrder}
            </span>
          )}
        </button>
        {size && (
          <span className={`text-xs ${state?.tone === 'low' ? 'font-medium text-amber-700' : state?.tone === 'out' ? 'text-slate-400' : 'text-slate-500'}`}>
            {[size.priceCents !== Math.min(...p.sizes.map((s) => s.priceCents)) ? formatCents(size.priceCents) : null, state?.note].filter(Boolean).join(' · ') || null}
          </span>
        )}
      </div>
    </div>
  )
}

/**
 * A bundle: what's in it, and "Choose its items", which opens a row per item
 * (chips for an item with something to choose), then one button that adds
 * the bundle as chosen. It stays open, so a second one for a sibling is a tap.
 */
function ByItems({ product: p, products, items, lowAt, full, onAdd }: {
  product: CounterProduct
  products: CounterProduct[]
  items: CounterItem[]
  lowAt: number
  full: boolean
  onAdd: (bundle: CounterProduct, choices: BundleChoice[]) => void
}) {
  const bundleItems = p.items ?? []
  const used = piecesInOrder(items, products)
  const canChoose = (item: CounterBundleItem) => (s: CounterBundleItem['sizes'][number]) => itemSizeState(s, item, used, lowAt).canAdd
  const soldOut = (item: CounterBundleItem) => (s: CounterBundleItem['sizes'][number]) => s.stockQty != null && s.stockQty < item.quantity
  const [open, setOpen] = useState(false)
  const [picks, setPicks] = useState<Record<string, Choices>>(() =>
    Object.fromEntries(bundleItems.filter((i) => i.options.length > 0).map((i) => [i.itemId, startingChoices(i.options, i.sizes, canChoose(i))])),
  )
  const choices = counterBundleChoices(p, picks)
  const own = p.sizes[0]
  const inOrder = own ? quantityIn(items, own.variantId) : 0
  const room = choices ? bundleRoomAtCounter(p, choices, items, products) : 0
  const blocked = !choices || room < 1 || (full && inOrder === 0)
  const next = bundleItems.find((i) => !counterItemSize(i, picks[i.itemId]))
  const saving = savingLabel(p.savingCents)

  if (!open) {
    return (
      <div className="mt-1.5 space-y-2">
        <p className="text-sm text-slate-600">
          {bundleSubtitle({ items: bundleItems })}
          {saving && <span className="font-medium text-amber-700"> · {saving}</span>}
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          className="relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3.5 text-sm font-semibold text-cyan-900 transition duration-150 hover:bg-cyan-100 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none"
        >
          <ChevronDownIcon className="h-4 w-4" aria-hidden="true" />
          Choose its items
          {inOrder > 0 && <span className="absolute -right-2 -top-2 min-w-6 rounded-full bg-accent px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums text-white shadow-sm" aria-hidden="true">{inOrder}</span>}
        </button>
      </div>
    )
  }

  return (
    <div className="mt-2.5 space-y-2.5">
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 transition duration-200 starting:opacity-0 motion-reduce:transition-none" aria-label={`In ${p.name}`}>
        {bundleItems.map((item) => {
          const size = counterItemSize(item, picks[item.itemId])
          const state = size ? itemSizeState(size, item, used, lowAt) : null
          return (
            <li key={item.itemId} className="space-y-2 px-3 py-2.5">
              <p className="flex flex-wrap items-center gap-x-2 text-sm">
                <span className="font-medium text-slate-900">{item.name}{item.quantity > 1 ? ` × ${item.quantity}` : ''}</span>
                {item.options.length === 0 ? (
                  <span className={`text-xs ${state?.tone === 'out' ? 'text-rose-700' : state?.tone === 'low' ? 'font-medium text-amber-700' : 'text-slate-500'}`}>{state?.note ?? 'Nothing to choose'}</span>
                ) : size ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-cyan-800">
                    <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />{size.label}
                    {state?.note && <span className={state.tone === 'low' ? 'text-amber-700' : 'font-normal text-slate-500'}> · {state.note}</span>}
                  </span>
                ) : null}
              </p>
              {item.options.length > 0 && (
                <OptionChips
                  idPrefix={`counter-${p.productId}-${item.itemId}`}
                  options={item.options}
                  choices={picks[item.itemId] ?? item.options.map(() => null)}
                  state={(i, value) => choiceState(item.sizes, picks[item.itemId] ?? item.options.map(() => null), i, value, canChoose(item), soldOut(item))}
                  onPick={(i, value) => setPicks({ ...picks, [item.itemId]: pickChoice(item.sizes, picks[item.itemId] ?? item.options.map(() => null), i, value, canChoose(item)) })}
                />
              )}
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => choices && onAdd(p, choices)}
          disabled={blocked}
          aria-label={choices ? `Add ${p.name}${inOrder ? `, ${inOrder} in the order` : ''}` : undefined}
          className="relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3.5 text-sm font-semibold text-cyan-900 transition duration-150 hover:bg-cyan-100 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 disabled:active:scale-100 motion-reduce:transition-none"
        >
          <PlusIcon className="h-4 w-4" aria-hidden="true" />
          {choices ? (room < 1 ? 'Not enough in stock' : `Add ${p.name}`) : next ? `${chooseLabel(next.options[Math.max(0, firstUnchosen(picks[next.itemId] ?? []))]?.name ?? 'Size')} for ${next.name}` : 'Not available'}
          {inOrder > 0 && (
            <span key={inOrder} className="absolute -right-2 -top-2 min-w-6 rounded-full bg-accent px-1.5 py-0.5 text-center text-[11px] font-bold tabular-nums text-white shadow-sm transition duration-200 starting:scale-125 motion-reduce:transition-none" aria-hidden="true">
              {inOrder}
            </span>
          )}
        </button>
        <button type="button" onClick={() => setOpen(false)} aria-expanded={true} className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-sm font-medium text-slate-500 hover:bg-slate-100 sm:min-h-9">
          Close
        </button>
      </div>
    </div>
  )
}
