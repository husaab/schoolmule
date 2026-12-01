'use client'

// A shop order on the family's own page (/pay/<token>, mockup 4's order
// page): "Order #1001", where it stands (Received → Ready → Picked up or Sent
// home, each step with the day it was reached), the items with their photos
// and how much of each has been handed over, how the family gets it, and the
// totals the page passes in (the same rows forms and requests show).

import React from 'react'
import { CheckIcon, HomeIcon, TruckIcon } from '@heroicons/react/24/outline'
import { formatCents } from '@/lib/paymentField'
import { gotItLabel, itemHandedOverLabel, orderChip, orderItemDetail, orderStepDays, orderSteps, type OrderTone } from '@/lib/shopCart'
import type { PublicPayment } from '@/services/types/payments'
import type { PublicOrder } from '@/services/types/shop'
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
                {handed && (
                  <p className={`mt-0.5 flex items-center gap-1 text-xs font-medium ${all ? 'text-emerald-700' : 'text-teal-700'}`}>
                    {all && <CheckIcon className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />}
                    {handed}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-sm font-medium tabular-nums text-slate-900">{formatCents(item.amountCents)}</span>
            </li>
          )
        })}
      </ul>

      {totals}

      {!cancelled && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
          {order.fulfilment === 'pickup' ? <HomeIcon className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" /> : <TruckIcon className="mt-0.5 h-5 w-5 shrink-0 text-teal-600" aria-hidden="true" />}
          <div>
            <p className="font-medium text-slate-900">{gotItLabel(order)}</p>
            {order.fulfilment === 'pickup' && order.pickupNote && order.status !== 'handed_over' && <p className="mt-0.5 whitespace-pre-line text-slate-600">{order.pickupNote}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
