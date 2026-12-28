'use client'

// The cart (/<school>/shop/cart): each line with − and + and Remove, its
// combination ("Youth M / Navy") and, once chosen, who it's for; the
// server's word on anything that can't be ordered as it is, with its one-tap
// fixes (lower it to what's left, put it on another child, or take it out),
// and the totals from its quote. A quantity changes the moment it's tapped
// and the totals follow. "Say who this is for" waits for checkout, where each
// line names its child. A bundle's line (slice 7) shows its items under it,
// each with its own problem; its fixes lower how many bundles, or go back to
// its page to choose again.
//
// Slice 8: "Have a code?" in the summary (the code stays with the cart until
// the order is placed or it is removed); each line shows what it would have
// cost crossed out and what came off, and the totals a Discounts line.

import React from 'react'
import Link from 'next/link'
import { ArrowLeftIcon, ShoppingBagIcon, TrashIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import {
  applyFix,
  cartCount,
  cartKeysFor,
  cartLineDetail,
  itemsLabel,
  lineFixes,
  productHref,
  quoteLineKey,
  quoteProblemCount,
  removeCartLine,
  setLineQuantity,
  shopHref,
  signInHref,
  withoutChooseChild,
  type QuoteFix,
} from '@/lib/shopCart'
import { changeChoicesHref, isBundleQuoteLine, partLabel, quoteParts } from '@/lib/shopBundles'
import { lineOff } from '@/lib/shopDiscounts'
import type { PublicShop, QuoteLine } from '@/services/types/shop'
import { useShop } from './ShopShell'
import { useCartQuote } from './useCartQuote'
import { CodeBox, LineOffNote, LinePrice } from './discountParts'
import { LineThumb, Notice, PhoneActionBar, Placeholder, QuantityStepper, Totals, card, primaryButton, secondaryButton } from './storefrontUi'

/** What a cart line needs from the page around it: its fixes, its link, the most it can be raised to, and (a bundle) where to choose again. */
export function lineProps(line: QuoteLine, shop: PublicShop, slug: string, key: string) {
  const product = shop.products.find((p) => p.productId === line.productId) ?? null
  const kids = shop.viewer.signedIn ? shop.viewer.children : []
  const href = line.productId ? productHref(slug, line.productId) : null
  return {
    href,
    fixes: lineFixes(line, { children: kids, product }),
    // The quote's maxQuantity is this line's own: what it may hold beside the size's other lines (and the limit).
    max: Math.max(line.quantity, line.maxQuantity, 1),
    chooseHref: href && isBundleQuoteLine(line) ? changeChoicesHref(href, key) : null,
    // A bundle without a photo of its own shows its first item's.
    thumbUrl: line.thumbUrl ?? product?.images[0]?.thumbUrl ?? product?.items?.find((i) => i.thumbUrl)?.thumbUrl ?? null,
  }
}

export default function ShopCartView() {
  const { shop, slug, cart, setCart, canShop, code, setCode } = useShop()
  const { quote: server, confirmed, pending, hadDiscount, error, retry } = useCartQuote(slug, cart, shop, code)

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

  // Who each line is for is said at checkout.
  const quote = withoutChooseChild(server, shop)
  const keys = cartKeysFor(cart, quote.lines)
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
          {quote.lines.map((line, n) => {
            const key = keys[n] ?? quoteLineKey(line)
            return (
              <CartLine
                key={key}
                line={line}
                {...lineProps(line, shop, slug, key)}
                onQuantity={(q) => setCart(setLineQuantity(cart, key, q))}
                onRemove={() => setCart(removeCartLine(cart, key))}
                onFix={(fix) => setCart(applyFix(cart, line, fix, key))}
                signIn={signInHref(shopHref(slug, 'cart'))}
              />
            )
          })}
          {quote.lines.length < cart.length && (
            <div className="flex items-center gap-3 p-4" aria-hidden="true">
              <Placeholder className="h-16 w-16 rounded-xl" />
              <div className="flex-1 space-y-2"><Placeholder className="h-4 w-1/2" /><Placeholder className="h-3 w-1/4" /></div>
            </div>
          )}
        </section>

        <aside className={`${card} space-y-4 p-5 lg:sticky lg:top-[calc(var(--page-bar)+1rem)]`} aria-label="Summary">
          <p className="flex justify-between text-sm text-slate-600">
            <span>{itemsLabel(cartCount(cart))}</span>
            {!confirmed && <span className="text-xs text-slate-400">Updating…</span>}
          </p>
          <div className="border-b border-slate-100 pb-3">
            <CodeBox kept={code} result={quote.code} confirmed={confirmed} onApply={setCode} onRemove={() => setCode(null)} />
          </div>
          <Totals quote={quote} updating={!confirmed} pending={pending} expectDiscount={hadDiscount} />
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
            {pending ? (
              <Placeholder className="mt-1 h-6 w-20" />
            ) : (
              <p className={`text-lg font-bold tabular-nums text-slate-900 transition-opacity duration-150 motion-reduce:transition-none ${confirmed ? '' : 'opacity-60'}`}>{formatCents(quote.totalCents)}</p>
            )}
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
  max,
  fixes,
  onQuantity,
  onRemove,
  onFix,
  signIn,
  chooseHref = null,
  thumbUrl,
  compact = false,
}: {
  line: QuoteLine
  href: string | null
  /** The most this line can go to: what's left of the size beside its other lines. */
  max: number
  fixes: QuoteFix[]
  onQuantity: (n: number) => void
  onRemove: () => void
  onFix: (fix: QuoteFix) => void
  signIn: string
  /** A bundle's page, to choose its items again for this line. */
  chooseHref?: string | null
  /** The photo to show, when the page knows a better one than the line's. */
  thumbUrl?: string | null
  compact?: boolean
}) {
  const parts = quoteParts(line)
  // Gone, sold out, closed, sign-in only or a limit reached: it can only come out, so no − and +.
  const removeOnly = fixes.length > 0 && fixes.every((f) => f.kind === 'remove')
  const name = [line.name, line.sizeLabel, line.studentName ? `for ${line.studentName}` : null].filter(Boolean).join(', ')
  // Something came off: the crossed-out price and the note say it, not "$24.00 each".
  const detail = cartLineDetail(lineOff(line) ? { ...line, quantity: 1 } : line)
  const title = href ? (
    <Link href={href} className="font-medium text-slate-900 hover:text-cyan-700">{line.name}</Link>
  ) : (
    <span className="font-medium text-slate-900">{line.name}</span>
  )
  return (
    <div className={`space-y-3 ${compact ? 'py-3' : 'p-4'}`}>
      <div className="flex gap-3">
        <LineThumb src={thumbUrl ?? line.thumbUrl} size={compact ? 'sm' : 'md'} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="line-clamp-2 text-sm leading-snug">{title}</p>
              {detail && <p className="text-xs text-slate-500">{detail}</p>}
              {!line.problem && <LineOffNote line={line} />}
              {parts.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 border-l-2 border-amber-200 pl-2.5" aria-label={`In ${line.name}`}>
                  {parts.map((part) => (
                    <li key={part.itemId} className={`text-xs leading-snug ${part.problem ? 'font-medium text-amber-800' : 'text-slate-600'}`}>
                      {partLabel(part, line.quantity)}
                      {/* The first problem is the line's own, in the box below. */}
                      {part.problem && part.problem !== line.problem?.message && <span className="block font-normal text-amber-900">{part.problem}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {(line.amountCents > 0 || lineOff(line)) && <LinePrice line={line} struck={Boolean(line.problem)} />}
          </div>
          <div className={`mt-2 flex items-center gap-2 ${removeOnly ? 'justify-end' : 'justify-between'}`}>
            {!removeOnly && <QuantityStepper value={line.quantity} max={max} onChange={onQuantity} name={name} compact />}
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
      {line.problem && fixes.length > 0 && (
        <div role="alert" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p>{line.problem.message}</p>
          <div className="flex flex-wrap items-center gap-2">
            {line.problem.code === 'SIGN_IN' && <Link href={signIn} className={`${secondaryButton} !py-1.5 sm:!min-h-9`}>Sign in</Link>}
            {fixes.map((fix) => {
              const look = fix.kind === 'remove' && fixes.length > 1
                ? 'inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-amber-900 underline-offset-2 hover:underline sm:min-h-9'
                : `${secondaryButton} !border-amber-300 !py-1.5 !text-amber-900 hover:!bg-amber-100 sm:!min-h-9`
              // Choosing again happens on the bundle's page.
              if (fix.kind === 'choose') return chooseHref ? <Link key="choose" href={chooseHref} className={look}>{fix.label}</Link> : null
              return (
                <button key={`${fix.kind}-${fix.kind === 'child' ? fix.studentId : ''}`} type="button" onClick={() => onFix(fix)} className={look}>
                  {fix.label}
                </button>
              )
            })}
          </div>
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
