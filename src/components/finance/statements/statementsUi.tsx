'use client'

// Small pieces the Statements page, its preview and its history share.

import React, { useEffect, useState } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import { statementObjectUrl } from '@/services/tuitionStatementsService'
import type { StatementFlag, StatementStatus } from '@/services/types/tuitionStatements'
import { flagText, isWarningFlag, money } from '@/lib/tuitionStatements'
import { errorMessage } from '../format'

export const card = 'rounded-2xl border border-line bg-white'
export const quietButton =
  'inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-fill px-3 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50'
export const linkButton =
  'cursor-pointer rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50'

const pill = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset'

export function FlagTag({ flag }: { flag: StatementFlag }) {
  const warn = isWarningFlag(flag)
  return (
    <span className={`${pill} ${warn ? 'bg-amber-50 text-amber-800 ring-amber-200/70' : 'bg-slate-50 text-slate-600 ring-slate-200'}`}>
      {warn && <ExclamationTriangleIcon className="h-3 w-3" aria-hidden />}
      {flagText(flag)}
    </span>
  )
}

/**
 * "Owes $1,150" / "Paid in full" / "Credit $650", as on the review row. With
 * unpaid earlier months left out (`earlierUnpaid`), "Nothing owing for this
 * period", as the statement itself says.
 */
export function StatusAmount({ status, owing, credit, included = true, earlierUnpaid = false }: { status: StatementStatus; owing: number; credit: number; included?: boolean; earlierUnpaid?: boolean }) {
  if (!included) return <span className="text-sm text-slate-400">Not included</span>
  if (status === 'owing') {
    return (
      <span className="text-right">
        <span className="block text-sm font-semibold tabular-nums text-slate-900">{money(owing)}</span>
        <span className="block text-xs text-slate-500">owing</span>
      </span>
    )
  }
  return (
    <span className="text-right">
      <span className="block text-sm font-medium text-emerald-700">{earlierUnpaid ? 'Nothing owing for this period' : 'Paid in full'}</span>
      {status === 'credit' && <span className="block text-xs tabular-nums text-slate-500">Credit {money(credit)}</span>}
    </span>
  )
}

/**
 * The server's PDF in a frame. The page never draws a statement itself: it
 * shows exactly the file a family gets.
 */
export function PdfFrame({ path, title, className = '' }: { path: string | null; title: string; className?: string }) {
  // What the last finished request gave, and for which path: while it is for
  // another path, this one is still loading.
  const [result, setResult] = useState<{ path: string; url: string | null; error: string | null } | null>(null)

  useEffect(() => {
    if (!path) return undefined
    let cancelled = false
    let made: string | null = null
    statementObjectUrl(path).then(
      ({ url: next }) => {
        if (cancelled) {
          URL.revokeObjectURL(next)
          return
        }
        made = next
        setResult({ path, url: next, error: null })
      },
      (err: unknown) => {
        if (!cancelled) setResult({ path, url: null, error: errorMessage(err, 'Could not make the statement') })
      },
    )
    return () => {
      cancelled = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [path])

  const current = result && result.path === path ? result : null
  const url = current?.url ?? null
  const error = current?.error ?? null
  const loading = !!path && !current

  return (
    <div className={`relative overflow-hidden rounded-xl border border-line bg-slate-50 ${className}`}>
      {url && !error && <iframe src={`${url}#toolbar=0&navpanes=0&view=FitH`} title={title} className="h-full w-full bg-white" />}
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/70">
          <Spinner size="lg" />
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
          <ExclamationTriangleIcon className="h-6 w-6 text-rose-400" aria-hidden />
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      )}
    </div>
  )
}
