'use client'

// Small pieces the school shop's public pages share: a product's photo (or a
// plain tile), the quantity stepper, badges, notices, the totals, the main
// button and the placeholders shown while the shop loads. Light, on brand,
// big enough to tap on a phone (44px), quiet motion that respects "reduce
// motion".

import React from 'react'
import { CheckCircleIcon, ExclamationTriangleIcon, InformationCircleIcon, MinusIcon, PlusIcon, ShoppingBagIcon, TagIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import { taxBreakdown } from '@/lib/paymentTax'
import type { BadgeTone } from '@/lib/shopCart'
import { DISCOUNTS_LABEL, discountView, discountsTitle, minusCents, showReasons, type DiscountView } from '@/lib/shopDiscounts'
import type { ShopQuote } from '@/services/types/shop'

export const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm'

/** The one obvious next step on a page. */
export const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition duration-150 hover:from-cyan-700 hover:to-teal-600 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 motion-reduce:transition-none motion-reduce:active:scale-100'

export const secondaryButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition duration-150 hover:border-cyan-200 hover:bg-cyan-50/60 hover:text-cyan-800 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none motion-reduce:active:scale-100'

export const textLink = 'font-medium text-cyan-700 underline-offset-2 hover:text-cyan-800 hover:underline'

/** A product's photo, or a soft tile with a bag when it has none. Fills its box. */
export function ProductPhoto({ src, alt = '', className = '', dim = false }: { src: string | null | undefined; alt?: string; className?: string; dim?: boolean }) {
  if (!src) {
    return (
      <span className={`flex h-full w-full items-center justify-center bg-gradient-to-br from-cyan-50 via-white to-teal-50 text-cyan-300 ${dim ? 'opacity-70' : ''} ${className}`} aria-hidden={alt ? undefined : true} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <ShoppingBagIcon className="h-1/3 w-1/3" />
      </span>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a photo from the shop's own storage
    <img src={src} alt={alt} loading="lazy" decoding="async" className={`h-full w-full object-cover ${dim ? 'opacity-60 grayscale-[35%]' : ''} ${className}`} />
  )
}

/** A bundle without a photo of its own: its items' photos, together. */
export function ItemsCollage({ thumbs, dim = false }: { thumbs: string[]; dim?: boolean }) {
  if (thumbs.length === 0) return <ProductPhoto src={null} dim={dim} />
  const grid = thumbs.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
  return (
    <span className={`grid h-full w-full ${grid} gap-1 bg-gradient-to-br from-amber-50 via-white to-cyan-50 p-1 ${dim ? 'opacity-70' : ''}`} aria-hidden="true">
      {thumbs.slice(0, 4).map((src, i) => (
        <span key={`${src}-${i}`} className={`overflow-hidden rounded-lg bg-white ${thumbs.length === 3 && i === 0 ? 'row-span-2' : ''}`}>
          <ProductPhoto src={src} />
        </span>
      ))}
    </span>
  )
}

/** A small square photo for a cart or order line. */
export function LineThumb({ src, size = 'md' }: { src: string | null | undefined; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-12 w-12 rounded-lg' : 'h-16 w-16 rounded-xl'
  return (
    <span className={`${box} block shrink-0 overflow-hidden border border-slate-200 bg-slate-50`}>
      <ProductPhoto src={src} />
    </span>
  )
}

const BADGE: Record<BadgeTone, string> = {
  warn: 'border-amber-200 bg-amber-50 text-amber-800',
  muted: 'border-slate-200 bg-white text-slate-600',
  info: 'border-cyan-200 bg-cyan-50 text-cyan-800',
}

export function Badge({ label, tone, className = '' }: { label: string; tone: BadgeTone; className?: string }) {
  return (
    <span className={`inline-flex max-w-full items-center truncate rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-sm ${BADGE[tone]} ${className}`}>{label}</span>
  )
}

const NOTICE = {
  warn: { box: 'border-amber-200 bg-amber-50 text-amber-900', icon: ExclamationTriangleIcon, iconClass: 'text-amber-500' },
  info: { box: 'border-cyan-100 bg-cyan-50 text-cyan-900', icon: InformationCircleIcon, iconClass: 'text-cyan-600' },
  good: { box: 'border-emerald-100 bg-emerald-50 text-emerald-900', icon: CheckCircleIcon, iconClass: 'text-emerald-500' },
  bad: { box: 'border-rose-100 bg-rose-50 text-rose-800', icon: ExclamationTriangleIcon, iconClass: 'text-rose-500' },
} as const

export function Notice({ tone = 'info', children, className = '', role }: { tone?: keyof typeof NOTICE; children: React.ReactNode; className?: string; role?: 'status' | 'alert' }) {
  const t = NOTICE[tone]
  const Icon = t.icon
  return (
    <div role={role} className={`flex gap-2.5 rounded-xl border px-4 py-3 text-sm ${t.box} ${className}`}>
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${t.iconClass}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
    </div>
  )
}

/**
 * − 2 +, from `min` to `max`. The number changes the moment it's tapped; the
 * page saves it. 44px targets on a phone.
 */
export function QuantityStepper({
  value,
  onChange,
  max,
  min = 1,
  name,
  disabled = false,
  compact = false,
}: {
  value: number
  onChange: (next: number) => void
  max: number
  min?: number
  /** What it counts, for screen readers: "Polo shirt, navy, Youth M". */
  name: string
  disabled?: boolean
  compact?: boolean
}) {
  const step = `flex ${compact ? 'h-11 w-11 sm:h-9 sm:w-9' : 'h-11 w-11'} items-center justify-center text-slate-600 transition-colors duration-150 hover:bg-cyan-50 hover:text-cyan-700 active:bg-cyan-100 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500 motion-reduce:transition-none`
  return (
    <div className="inline-flex shrink-0 items-center overflow-hidden rounded-xl border border-slate-300 bg-white" role="group" aria-label={`Quantity of ${name}`}>
      <button type="button" className={step} onClick={() => onChange(value - 1)} disabled={disabled || value <= min} aria-label={`One fewer ${name}`}>
        <MinusIcon className="h-4 w-4" />
      </button>
      <output className={`min-w-9 px-1 text-center text-sm font-semibold tabular-nums text-slate-900 ${compact ? 'sm:min-w-8' : ''}`} aria-live="polite">{value}</output>
      <button type="button" className={step} onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label={`One more ${name}`}>
        <PlusIcon className="h-4 w-4" />
      </button>
    </div>
  )
}

/**
 * Subtotal, a row per tax added on top, the total, and tax already in the
 * prices under it. Slice 8: when something came off, "Items" (what the lines
 * would have cost) and a Discounts line come first, with each reason under
 * it when there is more than one. `pending`: a code or the sibling percent
 * could change the total, so what depends on it waits for the server, shown
 * as placeholders shaped like the numbers (never a guess); `expectDiscount`
 * keeps the Discounts line's place while it does.
 */
export function Totals({
  quote,
  updating = false,
  totalLabel = 'Total',
  pending = false,
  expectDiscount = false,
}: {
  quote: Pick<ShopQuote, 'totalCents' | 'taxSummary' | 'subtotalCents' | 'listSubtotalCents' | 'discountCents' | 'discounts'>
  updating?: boolean
  totalLabel?: string
  pending?: boolean
  expectDiscount?: boolean
}) {
  const tax = taxBreakdown(quote.totalCents, quote.taxSummary)
  const off = discountView(quote)
  const waiting = pending && updating
  const showOff = Boolean(off) || (waiting && expectDiscount)
  const money = (cents: number, className = 'font-medium text-slate-900') =>
    waiting ? <Placeholder className="ml-auto h-4 w-16" /> : <span className={`tabular-nums ${className}`}>{formatCents(cents)}</span>
  return (
    <dl className={`space-y-2 text-sm transition-opacity duration-150 motion-reduce:transition-none ${updating ? 'opacity-60' : ''}`} aria-busy={updating}>
      {showOff ? (
        <>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-600">Items</dt>
            <dd className="font-medium tabular-nums text-slate-900">{formatCents(off?.itemsCents ?? quote.listSubtotalCents ?? quote.subtotalCents)}</dd>
          </div>
          <DiscountRows view={off} pending={waiting} />
        </>
      ) : tax.addedRows.length > 0 ? (
        <div className="flex justify-between gap-3">
          <dt className="text-slate-600">Subtotal</dt>
          <dd>{money(quote.subtotalCents)}</dd>
        </div>
      ) : null}
      {tax.addedRows.map((row, i) => (
        <div key={`${row.label}-${i}`} className="flex justify-between gap-3">
          <dt className="text-slate-600">{row.label}</dt>
          <dd>{money(row.cents)}</dd>
        </div>
      ))}
      <div className={`flex items-baseline justify-between gap-3 ${tax.addedRows.length > 0 || showOff ? 'border-t border-slate-100 pt-2' : ''}`}>
        <dt className="text-base font-semibold text-slate-900">{totalLabel}</dt>
        <dd className="text-lg font-bold tabular-nums text-slate-900">{waiting ? <Placeholder className="h-6 w-20" /> : formatCents(quote.totalCents)}</dd>
      </div>
      {tax.includedNote && !waiting && <p className="text-right text-xs text-slate-500">{tax.includedNote}</p>}
    </dl>
  )
}

/**
 * The Discounts line (teal, with a minus) and, when there is more than one
 * reason, a row for each under it. While the server works it out, a
 * placeholder.
 */
export function DiscountRows({ view, pending = false, className = '' }: { view: DiscountView | null; pending?: boolean; className?: string }) {
  if (pending || !view) {
    return (
      <div className={`flex items-center justify-between gap-3 ${className}`}>
        <dt className="flex items-center gap-1.5 text-teal-800"><TagIcon className="h-4 w-4" aria-hidden="true" />{DISCOUNTS_LABEL}</dt>
        <dd><Placeholder className="h-4 w-14" /></dd>
      </div>
    )
  }
  return (
    <>
      <div className={`flex justify-between gap-3 ${className}`}>
        <dt className="flex min-w-0 items-center gap-1.5 text-teal-800">
          <TagIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {/* "Discounts" is the line's own name; a single reason goes beside it. */}
          <span className="min-w-0"><span>{DISCOUNTS_LABEL}</span>{discountsTitle(view) !== DISCOUNTS_LABEL && <span> · {view.reasons[0].label}</span>}</span>
        </dt>
        <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-teal-700">{minusCents(view.discountCents)}</dd>
      </div>
      {showReasons(view) && view.reasons.map((r) => (
        <div key={r.label} className="flex justify-between gap-3 pl-5 text-xs">
          <dt className="min-w-0 text-slate-500">{r.label}</dt>
          <dd className="shrink-0 whitespace-nowrap tabular-nums text-slate-500">{minusCents(r.cents)}</dd>
        </div>
      ))}
    </>
  )
}

/** A grey block shaped like what's coming. */
export function Placeholder({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-lg bg-slate-200/70 motion-reduce:animate-none ${className}`} />
}

/** A bar fixed to the bottom of a phone's screen for the page's main action; inline from `lg` up. */
export function PhoneActionBar({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_-16px_rgba(15,23,42,0.25)] backdrop-blur lg:hidden ${className}`}
    >
      {children}
    </div>
  )
}

/** A spinner in a button while it works. */
export function ButtonSpinner() {
  return <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/70 border-t-transparent motion-reduce:animate-none" />
}
