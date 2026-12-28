'use client'

// Small pieces every Shop screen shares: the page frame, chips, a product's
// thumbnail, move up / move down buttons and a field's error line.

import React from 'react'
import { ChevronDownIcon, ChevronUpIcon, GiftIcon, IdentificationIcon, PhotoIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import type { ChipTone, StockSummary } from '@/lib/shop'
import { productChip } from '@/lib/shop'
import type { ShopProduct } from '@/services/types/shop'
import Link from 'next/link'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { PAGE, PAGE_BODY, headerBack } from '@/components/shell/PageHeader'

export const shopCard = 'rounded-2xl border border-slate-200 bg-white shadow-sm'

/** The admin page frame: sidebar, the title row (a PageHeader) and the main column. */
export function ShopPage({ header, children, width = 'max-w-7xl' }: { header: React.ReactNode; children: React.ReactNode; width?: string }) {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        {header}
        <div className={`${PAGE_BODY} ${width} flex w-full flex-col gap-5`}>{children}</div>
      </main>
    </>
  )
}

/** The way back to a shop list, above the title. */
export function ShopBack({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={headerBack}>
      <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" /> {children}
    </Link>
  )
}

const CHIP_TONES: Record<ChipTone, string> = {
  good: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  neutral: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
  warn: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
  bad: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
  info: 'bg-cyan-50 text-cyan-700 ring-1 ring-inset ring-cyan-200',
  muted: 'bg-white text-slate-500 border border-dashed border-slate-400',
}

export function Chip({ label, tone, className = '' }: { label: string; tone: ChipTone; className?: string }) {
  return (
    <span className={`inline-flex max-w-full items-center truncate whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${CHIP_TONES[tone]} ${className}`}>
      {label}
    </span>
  )
}

/** Draft, On sale, Order by Dec 5, Ordering closed, Archived. */
export function StatusChip({ product }: { product: Pick<ShopProduct, 'status' | 'orderBy' | 'orderingClosed'> }) {
  const { label, tone } = productChip(product)
  return <Chip label={label} tone={tone} />
}

/** "Bundle", beside a bundle's name (slice 7): amber, so it reads apart from the status chips. */
export function BundleChip({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 ${className}`}>
      <GiftIcon className="h-3.5 w-3.5" aria-hidden="true" />
      Bundle
    </span>
  )
}

/** "Staff" on a staff member's own order (slice 8): teal, beside the status chips. */
export function StaffChip({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 ring-1 ring-inset ring-teal-200 ${className}`}>
      <IdentificationIcon className="h-3.5 w-3.5" aria-hidden="true" />
      Staff
    </span>
  )
}

/** The Products table's Stock cell. */
export function StockSummaryCell({ summary }: { summary: StockSummary }) {
  if (summary.chips.length === 0) {
    return <span className={summary.text === 'Not counted' || summary.text === '—' ? 'text-slate-400' : 'text-slate-700'}>{summary.text}</span>
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      {summary.chips.map((c) => (
        <Chip key={c.label} label={c.label} tone={c.tone === 'out' ? 'bad' : 'warn'} />
      ))}
      {summary.more > 0 && <span className="text-xs text-slate-500">+{summary.more} more</span>}
    </div>
  )
}

/** A product's cover, or a plain dashed tile without one. */
export function ProductThumb({ url, alt = '', size = 'md' }: { url: string | null | undefined; alt?: string; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'h-9 w-9 rounded-lg' : 'h-11 w-11 rounded-xl'
  if (!url) {
    return (
      <span className={`${box} flex shrink-0 items-center justify-center border border-dashed border-slate-300 bg-white text-slate-300`} aria-hidden="true">
        <PhotoIcon className="h-5 w-5" />
      </span>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a photo from the shop's storage
    <img src={url} alt={alt} className={`${box} shrink-0 border border-slate-200 bg-slate-50 object-cover`} />
  )
}

const moveButton =
  'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-cyan-50 hover:text-cyan-700 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'

/** Move up / move down: keyboard and touch friendly, named for screen readers. */
export function MoveButtons({
  name,
  onMove,
  canUp,
  canDown,
  disabled = false,
  upLabel = 'Move up',
  downLabel = 'Move down',
}: {
  /** What moves, for the buttons' names: "Move Polo shirt up". */
  name: string
  onMove: (delta: -1 | 1) => void
  canUp: boolean
  canDown: boolean
  disabled?: boolean
  upLabel?: string
  downLabel?: string
}) {
  return (
    <span className="inline-flex items-center">
      <button type="button" className={moveButton} onClick={() => onMove(-1)} disabled={disabled || !canUp} aria-label={`${upLabel}: ${name}`} title={upLabel}>
        <ChevronUpIcon className="h-4 w-4" />
      </button>
      <button type="button" className={moveButton} onClick={() => onMove(1)} disabled={disabled || !canDown} aria-label={`${downLabel}: ${name}`} title={downLabel}>
        <ChevronDownIcon className="h-4 w-4" />
      </button>
    </span>
  )
}

/** A problem under the field it concerns. */
export function FieldError({ id, message }: { id?: string; message: string | null | undefined }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="mt-1 text-xs font-medium text-rose-600">
      {message}
    </p>
  )
}

/** A problem about a whole section or save. */
export function ErrorBanner({ message, children }: { message?: string | null; children?: React.ReactNode }) {
  if (!message && !children) return null
  return (
    <div role="alert" className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
      {message}
      {children}
    </div>
  )
}

/** Red border on a control with a problem. */
export const invalidClass = (bad: boolean) => (bad ? '!border-rose-300 !bg-rose-50/60 focus:!ring-rose-400' : '')

/** The loading spinner the payments screens use. */
export function SmallSpinner({ className = 'py-12' }: { className?: string }) {
  return (
    <div className={`flex justify-center ${className}`}>
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-cyan-500 border-t-transparent" />
    </div>
  )
}
