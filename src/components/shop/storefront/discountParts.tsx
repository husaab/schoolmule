'use client'

// The storefront's discount pieces (slice 8): "Have a code?" (one field and
// Apply; the code as a chip with Remove, applied with what it took off or
// with the server's own sentence when it can't be used), a line's price with
// the one it would have been crossed out and what came off, a price that is
// a staff price, and the short lines on the home page (the sibling price,
// staff prices). Light, on brand, 44px targets on a phone, quiet motion.

import React, { useState } from 'react'
import { CheckCircleIcon, SparklesIcon, TagIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import { CODE_INPUT_MAX, codeShown, lineOff, minusCents, normalizeCode, type PriceShown } from '@/lib/shopDiscounts'
import type { QuoteCode, QuoteLine } from '@/services/types/shop'
import { secondaryButton } from './storefrontUi'

const chip = 'inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border py-1 pl-3 pr-1 text-sm font-semibold'

/**
 * "Have a code?": a quiet link that opens one field and Apply. The code
 * kept with the cart shows as a chip: checking, applied (teal, with what it
 * took off) or refused (amber, with the server's sentence under it, exactly
 * as it was sent). Remove takes it away.
 */
export function CodeBox({ kept, result, confirmed, onApply, onRemove, disabled = false }: {
  kept: string | null
  result: QuoteCode | null | undefined
  confirmed: boolean
  onApply: (code: string) => void
  onRemove: () => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const shown = codeShown(kept, result, confirmed)

  const apply = () => {
    const code = normalizeCode(text)
    if (!code) return
    onApply(code)
    setOpen(false)
    setText('')
  }
  /** The field and Apply. `again`: under a code that couldn't be used, to try another (no Close, no focus grab). */
  const field = (again: boolean) => (
    // Not a <form>: checkout's own form is around it, and Enter here must never place the order.
    <div className="flex items-center gap-2 transition duration-150 starting:opacity-0 motion-reduce:transition-none" role="group" aria-label="Discount code">
      <label htmlFor="shop-code" className="sr-only">{again ? 'Try another code' : 'Discount code'}</label>
      <input
        id="shop-code"
        value={text}
        onChange={(e) => setText(e.target.value.toUpperCase())}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); apply() }
          if (e.key === 'Escape' && !again) { e.preventDefault(); setOpen(false) }
        }}
        maxLength={CODE_INPUT_MAX}
        autoFocus={!again}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder={again ? 'Try another code' : 'Code'}
        className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-semibold uppercase tracking-wider text-slate-900 placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 sm:text-sm"
      />
      <button type="button" onClick={apply} disabled={!normalizeCode(text) || disabled} className={`${secondaryButton} !px-4 sm:!min-h-9 sm:!py-1.5`}>Apply</button>
      {!again && (
        <button
          type="button"
          onClick={() => { setOpen(false); setText('') }}
          aria-label="Close the code box"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 sm:h-9 sm:w-9"
        >
          <XMarkIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  )

  if (shown.kind === 'none') {
    if (!open) {
      return (
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={disabled}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg text-sm font-medium text-cyan-700 transition-colors duration-150 hover:text-cyan-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:opacity-50 motion-reduce:transition-none sm:min-h-9"
        >
          <TagIcon className="h-4 w-4" aria-hidden="true" />Have a code?
        </button>
      )
    }
    return field(false)
  }

  const remove = (
    <button
      type="button"
      onClick={onRemove}
      disabled={disabled}
      aria-label="Remove"
      title={`Remove ${shown.code}`}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-current opacity-70 transition hover:bg-white/70 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:opacity-40"
    >
      <XMarkIcon className="h-4 w-4" aria-hidden="true" />
    </button>
  )

  if (shown.kind === 'checking') {
    return (
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        <span className={`${chip} border-slate-200 bg-slate-50 text-slate-700`}>
          <TagIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate tracking-wide">{shown.code}</span>
          <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
            <span aria-hidden="true" className="h-3 w-3 animate-spin rounded-full border-2 border-slate-300 border-t-transparent motion-reduce:animate-none" />
            Checking
          </span>
          {remove}
        </span>
      </div>
    )
  }

  if (shown.kind === 'applied') {
    return (
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        <span className={`${chip} border-teal-200 bg-teal-50 text-teal-800 transition duration-200 starting:scale-95 starting:opacity-0 motion-reduce:transition-none`}>
          <CheckCircleIcon className="h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
          <span className="truncate tracking-wide">{shown.code}</span>
          {shown.cents > 0 && <span className="shrink-0 whitespace-nowrap font-medium tabular-nums text-teal-700">{minusCents(shown.cents)}</span>}
          {remove}
        </span>
        <span className="sr-only">Code applied.</span>
      </div>
    )
  }

  return (
    <div className="space-y-1.5" aria-live="polite">
      <span className={`${chip} border-amber-200 bg-amber-50 text-amber-900`}>
        <TagIcon className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
        <span className="truncate tracking-wide line-through decoration-amber-400">{shown.code}</span>
        {remove}
      </span>
      <p role="status" className="text-sm text-amber-900">{shown.message}</p>
      {field(true)}
    </div>
  )
}

/**
 * A line's price: what is paid, and when something came off, what it would
 * have been crossed out above it. `struck`: the line can't be ordered.
 */
export function LinePrice({ line, struck = false }: { line: Pick<QuoteLine, 'amountCents' | 'listAmountCents' | 'discountCents' | 'discountLabel'>; struck?: boolean }) {
  const off = struck ? null : lineOff(line)
  return (
    <p className="shrink-0 text-right text-sm tabular-nums">
      {off && <span className="block text-xs text-slate-400 line-through"><span className="sr-only">Was </span>{formatCents(off.listCents)}</span>}
      <span className={`font-semibold ${struck ? 'text-slate-400 line-through' : off ? 'text-teal-700' : 'text-slate-900'}`}>
        {off && <span className="sr-only">Now </span>}
        {formatCents(line.amountCents)}
      </span>
    </p>
  )
}

/** Under a line's name, what came off it and why: "Sibling 10% · −$4.80". */
export function LineOffNote({ line }: { line: Pick<QuoteLine, 'amountCents' | 'listAmountCents' | 'discountCents' | 'discountLabel'> }) {
  const off = lineOff(line)
  if (!off) return null
  return (
    <p className="mt-0.5 flex items-start gap-1 text-xs font-medium text-teal-700">
      <TagIcon className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {/* The amount never breaks after its minus sign. */}
      <span className="min-w-0">
        {off.label && <>{off.label} · </>}
        <span className="whitespace-nowrap">{minusCents(off.offCents)}</span>
      </span>
    </p>
  )
}

/** A price as the product pages show it: for a staff viewer the staff price in teal with the ordinary one crossed out beside it. */
export function PriceTag({ shown, size = 'page', muted = false }: { shown: PriceShown; size?: 'page' | 'card'; muted?: boolean }) {
  if (!shown.staff) {
    return <span className={size === 'page' ? 'text-2xl font-bold tabular-nums text-slate-900' : `text-sm font-semibold tabular-nums sm:text-base ${muted ? 'text-slate-400' : 'text-slate-900'}`}>{shown.label}</span>
  }
  if (size === 'card') {
    return (
      <>
        <span className={`text-sm font-semibold tabular-nums sm:text-base ${muted ? 'text-slate-400' : 'text-teal-700'}`}>{shown.label}</span>
        {shown.was && <span className="text-xs tabular-nums text-slate-400 line-through"><span className="sr-only">Usually </span>{shown.was}</span>}
      </>
    )
  }
  return (
    <>
      <span className="text-2xl font-bold tabular-nums text-teal-700">{shown.label}</span>
      {shown.was && <span className="text-base tabular-nums text-slate-400 line-through"><span className="sr-only">Usually </span>{shown.was}</span>}
    </>
  )
}

/** One short line on the shop's home page: the sibling price, or that staff prices are shown. */
export function PerkLine({ tone = 'teal', children }: { tone?: 'teal' | 'amber'; children: React.ReactNode }) {
  return (
    <p className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium ring-1 ring-inset ${tone === 'amber' ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-teal-50 text-teal-900 ring-teal-200'}`}>
      <SparklesIcon className={`mt-0.5 h-4 w-4 shrink-0 ${tone === 'amber' ? 'text-amber-500' : 'text-teal-600'}`} aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
