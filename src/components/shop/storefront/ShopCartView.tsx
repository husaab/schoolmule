'use client'

// The cart (/<school>/shop/cart): each item with − and + and Remove, the
// server's word on anything that can't be ordered as it is (with a one-tap
// fix: lower it to what's left, or take it out), and the totals from its
// quote. A quantity changes the moment it's tapped and the totals follow.

import React from 'react'
import Link from 'next/link'
import { ArrowLeftIcon, ShoppingBagIcon, TrashIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import {
  applyQuoteFix,
  cartCount,
  itemsLabel,
  productHref,
  quoteFix,
  quoteProblemCount,
  removeItem,
  setItemQuantity,
  shopHref,
  signInHref,
} from '@/lib/shopCart'
import type { QuoteLine } from '@/services/types/shop'
import { useShop } from './ShopShell'
import { useCartQuote } from './useCartQuote'
import { LineThumb, Notice, PhoneActionBar, Placeholder, QuantityStepper, Totals, card, primaryButton, secondaryButton } from './storefrontUi'

export default function ShopCartView() {
  const { shop, slug, cart, setCart, canShop } = useShop()
  const { quote, confirmed, error, retry } = useCartQuote(slug, cart, shop)

  if (!shop) return <CartSkeleton />

  const keepShopping = (
    <Link href={shopHref(slug)} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-slate-600 transition-colors hover:text-cyan-700 sm:min-h-0">
      <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />Keep shopping
    </Link>
  )

  if (cart.length === 0) {
    return (
      <div className="space-y-5">
        {keepShopping}
        <div className={`${card} mx-auto max-w-xl px-6 py-12 text-center`}>
          <ShoppingBagIcon className="mx-auto h-12 w-12 text-cyan-300" aria-hidden="true" />
          <h1 className="mt-3 font-display text-xl font-bold text-slate-900">Your cart is empty</h1>
          <p className="mt-1 text-sm text-slate-500">Pick something from the shop and it shows here.</p>
          <Link href={shopHref(slug)} className={`${primaryButton} mt-6`}>Browse the shop</Link>
        </div>
      </div>
    )
  }

  const problems = quoteProblemCount(quote)
  // While a change is being checked, the estimate decides (checkout checks again), so the button doesn't blink.
  const ready = quote.canOrder && canShop
  const checkout = ready ? (
    <Link href={shopHref(slug, 'checkout')} className={`${primaryButton} w-full`}>Checkout</Link>
  ) : (
    <button type="button" disabled className={`${primaryButton} w-full`}>Checkout</button>
  )
  const why = !canShop
    ? 'The shop can’t take orders right now.'
    : problems > 0
      ? 'Fix what’s marked to check out.'
      : null

  return (
    <div className="space-y-5 pb-28 lg:pb-0">
      {keepShopping}
      <h1 className="font-display text-2xl font-bold text-slate-900">Your cart</h1>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-label="Items" className={`${card} divide-y divide-slate-100`}>
          {quote.lines.map((line) => (
            <CartLine
              key={line.variantId}
              line={line}
              href={line.productId ? productHref(slug, line.productId) : null}
              onQuantity={(n) => setCart(setItemQuantity(cart, line.variantId, n))}
              onRemove={() => setCart(removeItem(cart, line.variantId))}
              onFix={() => setCart(applyQuoteFix(cart, line))}
              signIn={signInHref(shopHref(slug, 'cart'))}
            />
          ))}
          {quote.lines.length < cart.length && (
            <div className="flex items-center gap-3 p-4" aria-hidden="true">
              <Placeholder className="h-16 w-16 rounded-xl" />
              <div className="flex-1 space-y-2"><Placeholder className="h-4 w-1/2" /><Placeholder className="h-3 w-1/4" /></div>
            </div>
          )}
        </section>

        <aside className={`${card} space-y-4 p-5 lg:sticky lg:top-24`} aria-label="Summary">
          <p className="flex justify-between text-sm text-slate-600">
            <span>{itemsLabel(cartCount(cart))}</span>
            {!confirmed && <span className="text-xs text-slate-400">Updating…</span>}
          </p>
          <Totals quote={quote} updating={!confirmed} />
          {error && (
            <Notice tone="bad" role="alert">
              <p>{error}</p>
              <button type="button" onClick={retry} className="font-medium underline underline-offset-2">Try again</button>
            </Notice>
          )}
          <div className="hidden lg:block">{checkout}</div>
          {why && <p className="text-center text-xs text-slate-500">{why}</p>}
        </aside>
      </div>

      <PhoneActionBar>
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Total</p>
            <p className={`text-lg font-bold tabular-nums text-slate-900 transition-opacity duration-150 motion-reduce:transition-none ${confirmed ? '' : 'opacity-60'}`}>{formatCents(quote.totalCents)}</p>
          </div>
          <div className="flex-1">{checkout}</div>
        </div>
      </PhoneActionBar>
    </div>
  )
}

export function CartLine({
  line,
  href,
  onQuantity,
  onRemove,
  onFix,
  signIn,
  compact = false,
}: {
  line: QuoteLine
  href: string | null
  onQuantity: (n: number) => void
  onRemove: () => void
  onFix: () => void
  signIn: string
  compact?: boolean
}) {
  const fix = quoteFix(line)
  // Gone, sold out, closed or sign-in only: it can only come out, so no − and +.
  const removeOnly = fix?.kind === 'remove'
  const name = line.sizeLabel ? `${line.name}, ${line.sizeLabel}` : line.name
  const title = href ? (
    <Link href={href} className="font-medium text-slate-900 hover:text-cyan-700">{line.name}</Link>
  ) : (
    <span className="font-medium text-slate-900">{line.name}</span>
  )
  return (
    <div className={`space-y-3 ${compact ? 'py-3' : 'p-4'}`}>
      <div className="flex gap-3">
        <LineThumb src={line.thumbUrl} size={compact ? 'sm' : 'md'} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="line-clamp-2 text-sm leading-snug">{title}</p>
              <p className="text-xs text-slate-500">
                {[line.sizeLabel, line.quantity > 1 ? `${formatCents(line.unitPriceCents)} each` : null].filter(Boolean).join(' · ')}
              </p>
            </div>
            {line.amountCents > 0 && (
              <p className={`shrink-0 text-sm font-semibold tabular-nums ${line.problem ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{formatCents(line.amountCents)}</p>
            )}
          </div>
          <div className={`mt-2 flex items-center gap-2 ${removeOnly ? 'justify-end' : 'justify-between'}`}>
            {!removeOnly && <QuantityStepper value={line.quantity} max={Math.max(line.quantity, line.maxQuantity, 1)} onChange={onQuantity} name={name} compact />}
            <button
              type="button"
              onClick={onRemove}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-slate-500 transition-colors duration-150 hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 motion-reduce:transition-none sm:min-h-9"
              aria-label={`Remove ${name}`}
            >
              <TrashIcon className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Remove</span>
            </button>
          </div>
        </div>
      </div>
      {line.problem && fix && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>{line.problem.message}</span>
          <span className="flex items-center gap-2">
            {line.problem.code === 'SIGN_IN' && <Link href={signIn} className={`${secondaryButton} !py-1.5 sm:!min-h-9`}>Sign in</Link>}
            <button type="button" onClick={onFix} className={`${secondaryButton} !border-amber-300 !py-1.5 !text-amber-900 hover:!bg-amber-100 sm:!min-h-9`}>{fix.label}</button>
          </span>
        </div>
      )}
    </div>
  )
}

function CartSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading your cart">
      <Placeholder className="h-5 w-32" />
      <Placeholder className="h-8 w-40" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className={`${card} divide-y divide-slate-100`}>
          {[0, 1].map((i) => (
            <div key={i} className="flex gap-3 p-4">
              <Placeholder className="h-16 w-16 rounded-xl" />
              <div className="flex-1 space-y-2"><Placeholder className="h-4 w-1/2" /><Placeholder className="h-3 w-1/4" /><Placeholder className="h-9 w-28 rounded-xl" /></div>
            </div>
          ))}
        </div>
        <div className={`${card} space-y-3 p-5`}><Placeholder className="h-4 w-20" /><Placeholder className="h-6 w-full" /><Placeholder className="h-11 w-full rounded-xl" /></div>
      </div>
    </div>
  )
}
