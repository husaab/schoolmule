'use client'

// "Used on 4 orders" (Shop → Discount codes, slice 8): the orders a code was
// used on, newest first, each a link to the order with what came off it.

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRightIcon, InboxStackIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalHeader } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { minusCents, usesLabel } from '@/lib/shopDiscounts'
import { orderDay, orderHref } from '@/lib/shopOrders'
import { getDiscountCodeOrders } from '@/services/shopService'
import type { DiscountCode, DiscountCodeOrder } from '@/services/types/shop'
import { OrderStatusChip, Placeholder } from '../orders/ordersUi'

export default function DiscountOrdersModal({ code, onClose }: { code: DiscountCode | null; onClose: () => void }) {
  return (
    <Modal isOpen={Boolean(code)} onClose={onClose} size="md" ariaLabel={code ? `Orders that used ${code.code}` : 'Orders'}>
      {code && <Orders key={code.codeId} code={code} />}
    </Modal>
  )
}

function Orders({ code }: { code: DiscountCode }) {
  const [orders, setOrders] = useState<DiscountCodeOrder[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    getDiscountCodeOrders(code.codeId)
      .then((res) => { if (live) { setOrders(res.data.orders); setError(null) } })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load the orders')) })
    return () => { live = false }
  }, [code.codeId, tick])

  const total = (orders ?? []).filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.discountCents, 0)

  return (
    <>
      <ModalHeader title={code.code} subtitle={usesLabel(code.uses)} icon={InboxStackIcon} />
      <ModalBody>
        {error && !orders ? (
          <div>
            <p role="alert" className="text-sm text-rose-600">{error}</p>
            <Button variant="secondary" className="mt-3" onClick={() => setTick((t) => t + 1)}>Try again</Button>
          </div>
        ) : !orders ? (
          <ul className="space-y-3" aria-busy="true" aria-label="Loading the orders">
            {[0, 1, 2].map((i) => <li key={i} className="flex justify-between gap-3"><Placeholder className="h-4 w-48" /><Placeholder className="h-4 w-14" /></li>)}
          </ul>
        ) : orders.length === 0 ? (
          <p className="text-sm text-slate-500">No order has used it yet.</p>
        ) : (
          <>
            <ul className="-mx-2 divide-y divide-slate-100">
              {orders.map((o) => (
                <li key={o.orderId}>
                  <Link href={orderHref(o.orderId)} className="group flex min-h-12 items-center gap-3 rounded-xl px-2 py-2.5 transition-colors duration-150 hover:bg-cyan-50/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 motion-reduce:transition-none">
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 group-hover:text-cyan-700">#{o.orderNumber}</span>
                        <OrderStatusChip status={o.status} />
                      </span>
                      <span className="block truncate text-xs text-slate-500">{orderDay(o.placedAt)} · {o.buyerName}</span>
                    </span>
                    <span className={`shrink-0 text-sm font-semibold tabular-nums ${o.status === 'cancelled' ? 'text-slate-400 line-through' : 'text-teal-700'}`}>{minusCents(o.discountCents)}</span>
                    <ChevronRightIcon className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-cyan-600" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            {total > 0 && <p className="border-t border-slate-100 pt-3 text-right text-sm text-slate-600">Taken off in all: <span className="font-semibold tabular-nums text-slate-900">{minusCents(total)}</span></p>}
          </>
        )}
      </ModalBody>
    </>
  )
}
