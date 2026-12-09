'use client'

// Shop → Orders → Packing slips: one order per sheet, sorted by grade, then
// student, then order number. Each has the school's and the shop's name, the
// order number, who it's for and their grade, pickup or sent home, every item
// with its size and quantity and a box to tick, paid or how much to collect,
// and the family's note. ?ids=a,b (the ticked orders, or one order) or
// ?status=new / ready. Print opens the browser's dialog; only the slips print.
// A bundle (slice 7) is its name with its items indented under it; the boxes
// to tick are on the items. Slice 8: "to collect" says what came off the
// order (and its code) when the server sends it; a staff member's own order
// is for "Staff".

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowLeftIcon, CheckIcon, HomeIcon, PrinterIcon, TruckIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/finance/format'
import { useRememberedHref } from '@/hooks/useFilterParams'
import { can } from '@/lib/permissions'
import { BULK_MAX, ORDERS_PATH, fulfilmentLong, orderDay, slipGrade, slipPaymentLine, slipsHref, sortSlips } from '@/lib/shopOrders'
import { getPackingSlips } from '@/services/shopOrdersService'
import { groupSlipLines, isBundleLine } from '@/lib/shopBundles'
import { STAFF_CHIP } from '@/lib/shopDiscounts'
import { formatCents } from '@/lib/paymentField'
import type { OrderStatus, PackingSlip, PackingSlipLine, PackingSlips } from '@/services/types/shop'
import { useUserStore } from '@/store/useUserStore'
import { shopCard } from '../shopUi'
import PrintShell from './PrintShell'
import { Placeholder } from './ordersUi'

function Slip({ slip, shopName, schoolName }: { slip: PackingSlip; shopName: string; schoolName: string }) {
  const collect = slip.balanceCents > 0
  const off = typeof slip.discountCents === 'number' && slip.discountCents > 0 ? slip.discountCents : 0
  return (
    <section className={`${shopCard} break-inside-avoid p-6 print:break-after-page print:rounded-none print:border-0 print:p-0 print:shadow-none print:last:break-after-auto`} aria-label={`Order #${slip.orderNumber}`}>
      <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{schoolName}</p>
          <p className="text-sm font-medium text-slate-700">{shopName}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold tabular-nums text-slate-900">#{slip.orderNumber}</p>
          <p className="text-xs text-slate-500">Placed {orderDay(slip.placedAt)}</p>
        </div>
      </header>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wider text-slate-500">For</p>
          <p className="text-xl font-semibold text-slate-900">{slip.forWhom || (slip.staffOrder ? STAFF_CHIP : slip.buyerName)}</p>
          {slipGrade(slip) && <p className="text-sm font-medium text-slate-700">{slipGrade(slip)}</p>}
          <p className="mt-0.5 text-sm text-slate-500">Ordered by {slip.buyerName}</p>
        </div>
        <p className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-900">
          {slip.fulfilment === 'send_home' ? <TruckIcon className="h-5 w-5" aria-hidden="true" /> : <HomeIcon className="h-5 w-5" aria-hidden="true" />}
          {fulfilmentLong(slip.fulfilment)}
        </p>
      </div>

      <table className="mt-5 w-full text-sm">
        <thead>
          <tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wider text-slate-500">
            <th className="w-10 py-2"><span className="sr-only">Packed</span></th>
            <th className="py-2">Item</th>
            <th className="py-2">Size</th>
            <th className="py-2 text-right">Qty</th>
          </tr>
        </thead>
        <tbody>
          {groupSlipLines(slip.lines).map(({ line: l, parts }, i) =>
            isBundleLine(l) ? (
              <React.Fragment key={`${l.name}-bundle-${i}`}>
                <tr className="border-b border-slate-200 bg-amber-50/40 print:bg-white">
                  <td className="py-2.5" />
                  <td className="py-2.5" colSpan={2}>
                    <span className="font-semibold text-slate-900">{l.name}</span>
                    <span className="ml-1.5 rounded border border-slate-300 px-1.5 py-px text-[11px] font-medium uppercase tracking-wider text-slate-600">Bundle</span>
                    {l.studentName && <span className="text-slate-500"> · for {l.studentName}</span>}
                  </td>
                  <td className="py-2.5 text-right text-base font-semibold tabular-nums text-slate-900">{l.quantity}</td>
                </tr>
                {parts.map((part, j) => <SlipRow key={`${part.name}-${part.sizeLabel}-${j}`} line={part} indented />)}
              </React.Fragment>
            ) : (
              <SlipRow key={`${l.name}-${l.sizeLabel}-${i}`} line={l} />
            ),
          )}
        </tbody>
      </table>

      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div className={`rounded-lg px-3 py-2 ${collect ? 'border-2 border-amber-500 bg-amber-50 text-amber-900 print:bg-white' : 'border border-slate-300 text-slate-800'}`}>
          <p className="text-base font-semibold">{slipPaymentLine(slip)}</p>
          {off > 0 && (
            <p className="text-xs font-medium">
              {formatCents(off)} {collect ? 'already taken off' : 'came off'}{slip.discountCode ? ` · code ${slip.discountCode}` : ''}
            </p>
          )}
        </div>
        {slip.note && (
          <div className="max-w-md text-sm">
            <p className="text-xs uppercase tracking-wider text-slate-500">Family’s note</p>
            <p className="whitespace-pre-line text-slate-900">“{slip.note}”</p>
          </div>
        )}
      </div>
    </section>
  )
}

/** One thing to pack, with its box to tick; a bundle's item sits indented under the bundle. */
function SlipRow({ line: l, indented = false }: { line: PackingSlipLine; indented?: boolean }) {
  const done = l.handedOver >= l.quantity
  return (
    <tr className="border-b border-slate-200">
      <td className={`py-2.5 ${indented ? 'pl-4' : ''}`}>
        <span className={`flex h-5 w-5 items-center justify-center rounded border-2 ${done ? 'border-slate-500 bg-slate-100' : 'border-slate-700'}`} role="img" aria-label={done ? 'Already handed over' : 'To pack'}>
          {done && <CheckIcon className="h-3.5 w-3.5 text-slate-600" strokeWidth={3} />}
        </span>
      </td>
      <td className="py-2.5">
        <span className={indented ? 'block border-l-2 border-slate-300 pl-3' : ''}>
          <span className="font-medium text-slate-900">{l.name}</span>
          {!indented && l.studentName && <span className="text-slate-500"> · for {l.studentName}</span>}
          {l.handedOver > 0 && <span className="block text-xs text-slate-500">{done ? 'Already handed over' : `${l.handedOver} of ${l.quantity} already handed over`}</span>}
        </span>
      </td>
      <td className="py-2.5 text-slate-800">{l.sizeLabel ?? '—'}</td>
      <td className="py-2.5 text-right text-base font-semibold tabular-nums text-slate-900">{l.quantity}</td>
    </tr>
  )
}

export default function PackingSlipsPage() {
  const user = useUserStore((s) => s.user)
  const ready = !!user.id && can(user, 'shop')
  const search = useSearchParams()
  const backHref = useRememberedHref(ORDERS_PATH)

  const ids = (search.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, BULK_MAX)
  const statusParam = search.get('status')
  const status: OrderStatus = statusParam === 'ready' ? 'ready' : 'new'
  const byIds = ids.length > 0
  const requestKey = byIds ? `ids:${ids.join(',')}` : `status:${status}`

  const [data, setData] = useState<{ key: string; slips: PackingSlips } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!ready) return
    let live = true
    const which = requestKey.startsWith('ids:') ? { ids: requestKey.slice(4).split(',') } : { status: requestKey.slice(7) as OrderStatus }
    getPackingSlips(which)
      .then((res) => { if (live) { setData({ key: requestKey, slips: res.data }); setError(null) } })
      .catch((err) => { if (live) setError(errorMessage(err, 'Could not load the packing slips')) })
    return () => { live = false }
  }, [ready, requestKey, tick])

  const slips = data ? sortSlips(data.slips.slips) : []
  const loading = !data || data.key !== requestKey

  const toolbar = (
    <>
      <Link href={backHref} className="-mb-2 inline-flex items-center gap-1.5 self-start rounded text-sm font-medium text-cyan-700 hover:text-cyan-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
        <ArrowLeftIcon className="h-4 w-4" /> Orders
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <PrinterIcon className="h-7 w-7 text-cyan-500" />
            Packing slips
          </h1>
          <p className="mt-1 text-slate-500">
            {loading ? 'One page per order, sorted by grade, then student.' : `${slips.length} ${slips.length === 1 ? 'order' : 'orders'}, one page each, sorted by grade, then student.`}
          </p>
        </div>
        <Button onClick={() => window.print()} disabled={loading || slips.length === 0} className="min-h-11 self-start sm:min-h-0">
          <PrinterIcon className="h-4 w-4" />Print
        </Button>
      </div>
      {!byIds && (
        <div className="flex gap-2" role="group" aria-label="Which orders">
          {(['new', 'ready'] as const).map((s) => (
            <Link
              key={s}
              href={slipsHref({ status: s })}
              replace
              aria-current={status === s ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium transition-colors sm:min-h-9 ${status === s ? 'border-cyan-300 bg-cyan-50 text-cyan-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
            >
              {s === 'new' ? 'New orders' : 'Ready orders'}
            </Link>
          ))}
        </div>
      )}
    </>
  )

  return (
    <PrintShell toolbar={toolbar}>
      {error && !data ? (
        <div className={`${shopCard} p-6 print:hidden`}>
          <p role="alert" className="text-sm text-rose-600">{error}</p>
          <Button variant="secondary" className="mt-3" onClick={() => setTick((t) => t + 1)}>Try again</Button>
        </div>
      ) : !data ? (
        <div className={`${shopCard} space-y-4 p-6 print:hidden`} aria-busy="true" aria-label="Loading the packing slips">
          <div className="flex justify-between"><Placeholder className="h-4 w-40" /><Placeholder className="h-7 w-20" /></div>
          <Placeholder className="h-6 w-56" />
          {[0, 1, 2].map((i) => <Placeholder key={i} className="h-5 w-full" />)}
        </div>
      ) : slips.length === 0 ? (
        <div className={`${shopCard} p-8 text-center text-sm text-slate-600 print:hidden`}>
          {byIds ? 'None of these orders can be packed.' : status === 'new' ? 'No new orders to pack.' : 'No ready orders waiting.'}{' '}
          <Link href={backHref} className="font-medium text-cyan-700 hover:underline">Back to the orders</Link>
        </div>
      ) : (
        <div className={`flex flex-col gap-5 transition-opacity duration-150 motion-reduce:transition-none print:block ${loading ? 'opacity-50' : ''}`}>
          {slips.map((s) => <Slip key={s.orderId} slip={s} shopName={data.slips.shopName} schoolName={data.slips.schoolName} />)}
        </div>
      )}
    </PrintShell>
  )
}
