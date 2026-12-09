'use client'

// One order on the Hand out screen: its number, who it's for and their grade,
// pickup or sent home, and each item with a big tick box (a stepper for more
// than one) and "Mark the rest handed over". A row with one item is one big
// tap target. An order that isn't paid says so and can't be ticked here.
//
// A tick shows at once and is sent in the background, one request at a time
// per order, carrying every count still to send (as on the office's order
// screen), so fast taps on several items all land. The server's answer
// replaces the order; a refusal puts the ticks back as the server has them.

import React, { useRef, useState } from 'react'
import { BanknotesIcon, CheckCircleIcon, HomeIcon, TruckIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import {
  NOT_PAID_HANDOUT,
  actionLabel,
  fulfilmentShort,
  handOverBody,
  handedOverProgress,
  handedOverTotals,
  handoutGrades,
  handoutLineStudent,
  orderDay,
  settlePending,
  statusAfterHandOver,
  withPending,
  type PendingHandOver,
} from '@/lib/shopOrders'
import { setHandoutHandedOver } from '@/services/shopHandoutService'
import type { HandoutOrder } from '@/services/types/shop'
import { ProductThumb, shopCard } from '../shopUi'
import { HandOverControl } from '../orders/ordersUi'

export default function HandoutCard({
  order,
  onAnswer,
  onRefused,
}: {
  order: HandoutOrder
  /** The server's answer: the order as it is now. */
  onAnswer: (order: HandoutOrder) => void
  /** A refusal (NOT_PAID, TOO_MANY, CANCELLED, not found, or no answer). */
  onRefused: (order: HandoutOrder, err: unknown) => void
}) {
  const [pending, setPending] = useState<PendingHandOver>({})
  const pendingRef = useRef<PendingHandOver>({})
  const sending = useRef(false)

  const flush = async () => {
    if (sending.current) return
    const sent = pendingRef.current
    if (Object.keys(sent).length === 0) return
    sending.current = true
    try {
      const res = await setHandoutHandedOver(order.orderId, handOverBody(sent))
      onAnswer(res.data)
    } catch (err) {
      onRefused(order, err)
    } finally {
      pendingRef.current = settlePending(pendingRef.current, sent)
      setPending(pendingRef.current)
      sending.current = false
    }
    if (Object.keys(pendingRef.current).length > 0) void flush()
  }

  const handOver = (lineId: string, handedOver: number) => {
    pendingRef.current = { ...pendingRef.current, [lineId]: handedOver }
    setPending(pendingRef.current)
    void flush()
  }

  const lines = withPending(order.lines, pending)
  const handing = Object.keys(pending).length > 0
  const status = statusAfterHandOver(order.status, lines)
  const totals = handedOverTotals(lines)
  const done = status === 'handed_over'
  const locked = !order.paid

  // Every item still to hand over, shown at once and sent like the ticks.
  const handOverRest = () => {
    const next: Record<string, number> = { ...pendingRef.current }
    for (const l of lines) if (l.handedOver < l.quantity) next[l.lineId] = l.quantity
    pendingRef.current = next
    setPending(next)
    void flush()
  }

  const Getting = order.fulfilment === 'send_home' ? TruckIcon : HomeIcon
  const grades = handoutGrades(order)

  return (
    <article className={`${shopCard} overflow-hidden transition-colors duration-150 motion-reduce:transition-none ${done ? '!border-emerald-200' : ''}`} aria-labelledby={`handout-${order.orderId}`}>
      <header className={`flex items-start justify-between gap-3 px-4 pb-3 pt-4 ${done ? 'bg-emerald-50/50' : ''}`}>
        <div className="min-w-0">
          <h2 id={`handout-${order.orderId}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-lg font-bold tabular-nums text-slate-900">#{order.orderNumber}</span>
            <span className="min-w-0 break-words text-base font-semibold text-slate-900">{order.forWhom || 'No name given'}</span>
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">{[grades, orderDay(order.placedAt)].filter(Boolean).join(' · ')}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 ring-1 ring-inset ring-teal-200">
          <Getting className="h-4 w-4" aria-hidden="true" />
          {fulfilmentShort(order.fulfilment)}
        </span>
      </header>

      {locked && (
        <p role="status" className="mx-4 mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900">
          <BanknotesIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
          {NOT_PAID_HANDOUT}
        </p>
      )}

      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {lines.map((l) => {
          const name = [l.name, l.sizeLabel].filter(Boolean).join(', ')
          const forWho = handoutLineStudent(order, l)
          // The stepper says how many ("1 of 2"); the line says only what and for whom.
          const detail = [l.sizeLabel, forWho ? `for ${forWho}` : null].filter(Boolean).join(' · ')
          const lineDone = l.handedOver >= l.quantity
          const body = (
            <>
              <ProductThumb url={l.thumbUrl} />
              <span className="block min-w-0 flex-1">
                <span className={`line-clamp-2 break-words text-[15px] font-medium leading-snug ${locked ? 'text-slate-500' : 'text-slate-900'}`}>{l.name}</span>
                {detail && <span className="mt-0.5 block text-sm text-slate-600">{detail}</span>}
              </span>
              <HandOverControl
                size="lg"
                name={name}
                quantity={l.quantity}
                handedOver={l.handedOver}
                disabled={locked}
                saving={l.lineId in pending}
                onChange={(n) => handOver(l.lineId, n)}
              />
            </>
          )
          const rowClass = `flex min-h-[4.5rem] items-center gap-3 py-2 pl-4 pr-2 transition-colors duration-150 motion-reduce:transition-none ${lineDone ? 'bg-emerald-50/40' : ''}`
          return (
            <li key={l.lineId}>
              {/* One of something: the whole row is the tick box's label, one big target. */}
              {l.quantity <= 1 && !locked ? <label className={`${rowClass} cursor-pointer hover:bg-cyan-50/30`}>{body}</label> : <div className={rowClass}>{body}</div>}
            </li>
          )
        })}
      </ul>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
        {done ? (
          <p className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-emerald-700">
            <CheckCircleIcon className="h-5 w-5" aria-hidden="true" />
            All handed over
          </p>
        ) : (
          <p className="text-sm text-slate-600">{handedOverProgress(totals.handed, totals.total) ?? (totals.total === 1 ? '1 item' : `${totals.total} items`)}</p>
        )}
        {!done && !locked && totals.remaining > 0 && (lines.length > 1 || lines.some((l) => l.quantity > 1)) && (
          <Button variant="secondary" onClick={handOverRest} disabled={handing} className="min-h-11 border-emerald-200 text-emerald-800 hover:!bg-emerald-50">
            <CheckCircleIcon className="h-5 w-5" aria-hidden="true" />
            {actionLabel('handOverRest', lines)}
          </Button>
        )}
      </footer>
    </article>
  )
}
