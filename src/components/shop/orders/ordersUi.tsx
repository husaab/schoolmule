'use client'

// Pieces the order screens share: the status and payment chips, the tick box
// or stepper that hands an item over, placeholders shaped like the content
// while it loads, and the small secondary links in a page's header.

import React from 'react'
import Link from 'next/link'
import { CheckIcon, MinusIcon, PlusIcon } from '@heroicons/react/24/outline'
import { NOTHING_PAID, orderPaymentChip, orderStatusChip, shownPayment } from '@/lib/shopOrders'
import type { OrderPayment, OrderStatus } from '@/services/types/shop'
import { Chip } from '../shopUi'

export const OrderStatusChip = ({ status }: { status: OrderStatus }) => {
  const { label, tone } = orderStatusChip(status)
  return <Chip label={label} tone={tone} />
}

/** The payment chip; a cancelled order nothing was paid on says so quietly instead. */
export const OrderPaymentChip = ({ payment, status }: { payment: OrderPayment; status: OrderStatus }) => {
  const shown = shownPayment({ status, payment })
  if (!shown) return <span className="text-xs text-slate-400">{NOTHING_PAID}</span>
  const { label, tone } = orderPaymentChip(shown)
  return <Chip label={label} tone={tone} />
}

/** A grey block that pulses (not with "reduce motion"), the shape of what's coming. */
export const Placeholder = ({ className = '' }: { className?: string }) => (
  <span aria-hidden="true" className={`block rounded-md bg-slate-100 motion-safe:animate-pulse ${className}`} />
)

const smallLinkClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0'

/** A header link that looks like the secondary buttons beside it. */
export function HeaderLink({ href, icon: Icon, children, className = '' }: { href: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>>; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={`${smallLinkClass} ${className}`}>
      <Icon className="h-4 w-4" aria-hidden="true" />
      {children}
    </Link>
  )
}

export const headerButtonClass = smallLinkClass

/** A small spinner beside something being saved. */
export const Saving = ({ label = 'Saving' }: { label?: string }) => (
  <span className="inline-flex items-center" role="status">
    <span className="h-3.5 w-3.5 rounded-full border-2 border-cyan-500 border-t-transparent motion-safe:animate-spin" aria-hidden="true" />
    <span className="sr-only">{label}</span>
  </span>
)

/**
 * Handing an item over: a tick box for one of something, a stepper ("2 of
 * 3") for more. Each tap is one item, shown at once; `saving` while the
 * server hasn't answered. `lg` is the Hand out screen's, for a thumb at a
 * classroom door.
 */
export function HandOverControl({
  name,
  quantity,
  handedOver,
  disabled,
  saving,
  onChange,
  size = 'md',
}: {
  /** What it is, for screen readers: "Polo shirt, navy, Youth M". */
  name: string
  quantity: number
  handedOver: number
  disabled: boolean
  saving: boolean
  onChange: (handedOver: number) => void
  size?: 'md' | 'lg'
}) {
  const done = handedOver >= quantity
  const lg = size === 'lg'
  if (quantity <= 1) {
    return (
      <span className="inline-flex items-center gap-2">
        {saving && lg && <Saving />}
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`Handed over: ${name}`}
          disabled={disabled}
          onClick={() => onChange(done ? 0 : 1)}
          className={`group inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed ${lg ? 'h-14 w-14' : '-m-2 h-11 w-11'}`}
        >
          <span
            className={`flex items-center justify-center border-2 transition-colors duration-150 motion-reduce:transition-none ${lg ? 'h-9 w-9 rounded-lg' : 'h-6 w-6 rounded-md'} ${
              done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white group-hover:border-cyan-500 group-disabled:group-hover:border-slate-300'
            } ${disabled ? 'opacity-50' : ''}`}
          >
            {done && <CheckIcon className={lg ? 'h-6 w-6' : 'h-4 w-4'} strokeWidth={3} />}
          </span>
        </button>
        {saving && !lg && <Saving />}
      </span>
    )
  }
  const step = lg
    ? 'inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-cyan-50 hover:text-cyan-700 active:bg-cyan-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent'
    : 'inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-cyan-50 hover:text-cyan-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent sm:h-9 sm:w-9'
  return (
    <span className="inline-flex items-center gap-1.5">
      {saving && lg && <Saving />}
      <span
        className={`inline-flex items-center rounded-xl border ${done ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white'} ${lg && disabled ? 'opacity-60' : ''}`}
        role="group"
        aria-label={`Handed over: ${name}`}
      >
        <button type="button" className={step} disabled={disabled || handedOver <= 0} onClick={() => onChange(handedOver - 1)} aria-label={`One fewer handed over: ${name}`}>
          <MinusIcon className={lg ? 'h-5 w-5' : 'h-4 w-4'} />
        </button>
        <span className={`${lg ? 'min-w-[4.5rem] text-base' : 'min-w-[3.5rem] text-sm'} text-center tabular-nums ${done ? 'font-semibold text-emerald-700' : 'text-slate-800'}`} aria-live="polite">
          {handedOver} of {quantity}
        </span>
        <button type="button" className={step} disabled={disabled || done} onClick={() => onChange(handedOver + 1)} aria-label={`One more handed over: ${name}`}>
          <PlusIcon className={lg ? 'h-5 w-5' : 'h-4 w-4'} />
        </button>
      </span>
      {saving && !lg && <Saving />}
    </span>
  )
}
