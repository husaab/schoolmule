'use client'

// A shop order on the family's own page (/pay/<token>, mockup 4's order
// page): "Order #1001", where it stands (Received → Ready → Picked up or Sent
// home, each step with the day it was reached), the items with their photos
// and how much of each has been handed over, how the family gets it, and the
// totals the page passes in (the same rows forms and requests show). A
// bundle (slice 7) is one entry with its items indented under it, each with
// its size and how much of it has been handed over. Slice 8: a line that
// had something off shows its price before crossed out and why.

import React from 'react'
import { CheckIcon, HomeIcon, TruckIcon } from '@heroicons/react/24/outline'
import { gotItLabel, itemHandedOverLabel, orderChip, orderItemDetail, orderStepDays, orderSteps, type OrderTone } from '@/lib/shopCart'
import type { PublicPayment } from '@/services/types/payments'
import type { PublicOrder, PublicOrderPart } from '@/services/types/shop'
import { partsProgress } from '@/lib/shopBundles'
import { STAFF_CHIP } from '@/lib/shopDiscounts'
import { LineOffNote, LinePrice } from './discountParts'
import { LineThumb } from './storefrontUi'

const CHIP: Record<OrderTone, string> = {
  good: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  info: 'border-cyan-200 bg-cyan-50 text-cyan-800',
  warn: 'border-amber-200 bg-amber-50 text-amber-800',
  muted: 'border-slate-200 bg-slate-100 text-slate-600',
}

const placedOn = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' })

export default function ShopOrderCard({ payment, order, paid, totals }: { payment: PublicPayment; order: PublicOrder; paid: boolean; totals: React.ReactNode }) {
  const chip = payment.status === 'refunded' ? { label: 'Refunded', tone: 'muted' as const } : orderChip(order, paid)
  const steps = orderSteps(order)
  const stepDays = orderStepDays(order)
  const showSteps = order.status !== 'cancelled' && order.status !== 'awaiting_payment'
  const cancelled = order.status === 'cancelled'
  return (
    <div className="rounded-2xl border border-slate-200 border-t-4 border-t-cyan-500 bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-bold text-slate-900">Order #{order.orderNumber}</h1>
          <p className="text-sm text-slate-500">{order.shopName} · {placedOn(order.placedAt)}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${CHIP[chip.tone]}`}>{chip.label}</span>
          {order.staffOrder && <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800 ring-1 ring-inset ring-teal-200">{STAFF_CHIP}</span>}
          {payment.testMode && <span className="rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-xs text-slate-500">Test</span>}
        </div>
      </div>

      {showSteps && (
        <ol className="mt-5 grid grid-cols-3 gap-2" aria-label="Where your order is">
          {steps.map((s, i) => {
            // The step it's at now is ringed in cyan, unless it's the last one (all done).
            const now = s.current && i < steps.length - 1
            return (
              <li key={s.label} className="flex flex-col gap-1.5" aria-current={s.current ? 'step' : undefined}>
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200 motion-reduce:transition-none ${
                      now ? 'border-cyan-600 bg-cyan-50 text-cyan-700' : s.done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white'
                    }`}
                    aria-hidden="true"
                  >
                    {now ? <span className="h-2 w-2 rounded-full bg-cyan-600" /> : s.done && <CheckIcon className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  {i < steps.length - 1 && <span className={`h-0.5 flex-1 rounded ${steps[i + 1].done ? 'bg-emerald-500' : 'bg-slate-200'}`} aria-hidden="true" />}
                </div>
                <span className={`text-xs ${s.current ? 'font-semibold text-cyan-800' : s.done ? 'text-slate-700' : 'text-slate-400'}`}>
                  {s.label}
                  <span className="sr-only">{s.current ? ' (where it is now)' : s.done ? ' (done)' : ' (still to come)'}</span>
                </span>
                {stepDays[i] && <span className="-mt-1 text-[11px] text-slate-500">{stepDays[i]}</span>}
              </li>
            )
          })}
        </ol>
      )}

      <ul className={`mt-5 divide-y divide-slate-100 border-t border-slate-100 ${cancelled ? 'opacity-70' : ''}`}>
        {order.items.map((item, i) => {
          const parts = Array.isArray(item.parts) ? item.parts : []
          if (parts.length > 0) return <BundleEntry key={`${item.name}-bundle-${i}`} item={item} parts={parts} order={order} cancelled={cancelled} />
          const handed = cancelled ? null : itemHandedOverLabel(item, order)
          const all = (item.handedOver ?? 0) >= item.quantity
          return (
            <li key={`${item.name}-${item.sizeLabel}-${i}`} className="flex items-center gap-3 py-3">
              <LineThumb src={item.thumbUrl} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">
                  {item.name}
                  {item.quantity > 1 && <span className="font-normal text-slate-500"> × {item.quantity}</span>}
                </p>
                {orderItemDetail(item) && <p className="text-xs text-slate-500">{orderItemDetail(item)}</p>}
                <LineOffNote line={item} />
                {handed && (
                  <p className={`mt-0.5 flex items-center gap-1 text-xs font-medium ${all ? 'text-emerald-700' : 'text-teal-700'}`}>
                    {all && <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
                    {handed}
                  </p>
                )}
              </div>
              <LinePrice line={item} />
            </li>
          )
        })}
      </ul>

      {totals}

      {!cancelled && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
          {order.fulfilment === 'pickup' ? <HomeIcon className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" /> : <TruckIcon className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />}
          <div>
            <p className="font-medium text-slate-900">{order.staffOrder && order.fulfilment === 'send_home' && order.status !== 'handed_over' ? 'It will be sent home.' : gotItLabel(order)}</p>
            {order.fulfilment === 'pickup' && order.pickupNote && order.status !== 'handed_over' && <p className="mt-0.5 whitespace-pre-line text-slate-600">{order.pickupNote}</p>}
          </div>
        </div>
      )}
    </div>
  )
}

/** A bundle: its name, price and how much of it is handed over, then its items, indented. */
function BundleEntry({ item, parts, order, cancelled }: { item: PublicOrder['items'][number]; parts: PublicOrderPart[]; order: PublicOrder; cancelled: boolean }) {
  const progress = cancelled ? null : partsProgress(parts)
  const all = parts.every((p) => p.handedOver >= p.quantity)
  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <LineThumb src={item.thumbUrl ?? parts.find((p) => p.thumbUrl)?.thumbUrl ?? null} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-900">
            {item.name}
            {item.quantity > 1 && <span className="font-normal text-slate-500"> × {item.quantity}</span>}
          </p>
          {item.studentName && <p className="text-xs text-slate-500">for {item.studentName}</p>}
          <LineOffNote line={item} />
          {progress && (
            <p className={`mt-0.5 flex items-center gap-1 text-xs font-medium ${all ? 'text-emerald-700' : 'text-teal-700'}`}>
              {all && <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
              {all && order.handedOverAt ? itemHandedOverLabel({ quantity: 1, handedOver: 1 }, order) : progress}
            </p>
          )}
        </div>
        <LinePrice line={item} />
      </div>
      <ul className="ml-6 mt-2 space-y-1.5 border-l-2 border-amber-200 pl-4" aria-label={`In ${item.name}`}>
        {parts.map((p, i) => {
          const done = !cancelled && p.handedOver >= p.quantity && p.quantity > 0
          return (
            <li key={`${p.name}-${p.sizeLabel}-${i}`} className="flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 text-slate-800">
                {p.name}
                {p.quantity > 1 && <span className="text-slate-500"> × {p.quantity}</span>}
                {p.sizeLabel && <span className="text-slate-500"> · {p.sizeLabel}</span>}
              </span>
              {!cancelled && p.handedOver > 0 && (
                <span className={`flex shrink-0 items-center gap-1 text-xs font-medium ${done ? 'text-emerald-700' : 'text-teal-700'}`}>
                  {done && <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
                  {done ? 'Handed over' : `${p.handedOver} of ${p.quantity}`}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </li>
  )
}
