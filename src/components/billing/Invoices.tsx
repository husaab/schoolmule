'use client'
// The school's invoices, the newest first, with Stripe's own files to keep.

import { useCallback, useEffect, useState } from 'react'
import { ArrowDownTrayIcon, ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/shared/modalKit'
import { billingFailure, invoiceRow, type InvoiceRow } from '@/lib/billingManage'
import { getInvoices } from '@/services/billingService'
import BillingSection from './BillingSection'

const LINK = 'inline-flex min-h-8 items-center gap-1.5 rounded text-sm font-medium text-accent-strong underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const TONES = { good: 'bg-emerald-50 text-emerald-800', bad: 'bg-rose-50 text-rose-800', neutral: 'bg-fill text-slate-700' }

function Files({ row }: { row: InvoiceRow }) {
  const of = row.number || row.date
  return (
    <span className="flex flex-wrap gap-x-4">
      {row.pdfUrl && (
        <a href={row.pdfUrl} target="_blank" rel="noopener noreferrer" className={LINK} aria-label={`Download invoice ${of}`}>
          <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />Download
        </a>
      )}
      {row.receiptUrl && (
        <a href={row.receiptUrl} target="_blank" rel="noopener noreferrer" className={LINK} aria-label={`Receipt for invoice ${of}`}>
          <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />Receipt
        </a>
      )}
    </span>
  )
}

export function InvoiceList({ rows }: { rows: InvoiceRow[] }) {
  if (rows.length === 0) return <p className="text-sm text-slate-600">No invoices yet.</p>
  return (
    <ul className="divide-y divide-line">
      {rows.map((row, i) => (
        <li key={row.number || i} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 py-3 first:pt-0 sm:grid-cols-[minmax(0,1fr)_auto_11rem]">
          <div className="min-w-0 text-sm">
            <p className="font-medium text-slate-900">{row.date}</p>
            {row.number && <p className="truncate text-slate-500">{row.number}</p>}
            {row.note && <p className="text-slate-500">{row.note}</p>}
          </div>
          <div className="space-y-1 text-right text-sm">
            <p className="font-medium tabular-nums text-slate-900">{row.amount}</p>
            <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${TONES[row.tone]}`}>{row.status}</span>
          </div>
          <div className="col-span-2 sm:col-span-1 sm:justify-self-end"><Files row={row} /></div>
        </li>
      ))}
    </ul>
  )
}

interface InvoicesProps {
  /** What the plan stands at. Another plan, payment or cancellation reads the list again. */
  of: string
  /** Shown only if there are any: a school without a plan may have paid for one before, or never. */
  ifAny: boolean
  /** The school's plan was agreed with SchoolMule, which has words of its own. */
  ownerSet: boolean
}

export default function Invoices({ of, ifAny, ownerSet }: InvoicesProps) {
  const [rows, setRows] = useState<InvoiceRow[] | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  const load = useCallback(() => {
    let wanted = true
    getInvoices().then(
      (invoices) => { if (wanted) { setRows(invoices.map(invoiceRow)); setFailed(null) } },
      (err) => { if (wanted) setFailed(billingFailure(err, 'invoices', ownerSet).text) },
    )
    return () => { wanted = false }
  }, [ownerSet])
  useEffect(() => load(), [load, of])

  if (ifAny && !failed && !rows?.length) return null
  return (
    <BillingSection id="invoices" title="Invoices">
      {rows ? <InvoiceList rows={rows} />
        : failed ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
            {failed}
            <Button type="button" variant="secondary" onClick={() => { setFailed(null); load() }}>Try again</Button>
          </div>
        ) : <p role="status" className="text-sm text-slate-500">Loading your invoices…</p>}
    </BillingSection>
  )
}
