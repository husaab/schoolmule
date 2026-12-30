'use client'

// A send's emails as they go: each family queued, sent or failed, Retry for
// the failed ones and Cancel for the ones still queued. The server sends
// them; closing the page stops nothing. Used right after Send and in a
// history entry, where each family also has its PDF as sent and Resend.

import React, { useCallback, useState } from 'react'
import { ArrowPathIcon, DocumentTextIcon, NoSymbolIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline'
import { useDeliveryPolling } from '@/hooks/useDeliveryPolling'
import { useNotificationStore } from '@/store/useNotificationStore'
import {
  cancelStatementRun,
  getStatementRun,
  resendStatement,
  retryStatementRun,
} from '@/services/tuitionStatementsService'
import type { StatementFamilyDelivery, StatementRunDelivery } from '@/services/types/tuitionStatements'
import { familyDeliveryLabel, money, runDeliveryLine } from '@/lib/tuitionStatements'
import ConfirmActionModal, { type ConfirmRequest } from '../ConfirmActionModal'
import { formatDateTime } from '../format'
import { linkButton, quietButton } from './statementsUi'

const TONE = { muted: 'text-slate-500', success: 'text-emerald-700', danger: 'text-rose-700' } as const

interface StatementDeliveryProps {
  runId: string
  /** History: each family's PDF as sent, and Resend. */
  detailed?: boolean
  onViewPdf?: (family: StatementFamilyDelivery, run: StatementRunDelivery) => void
  onChanged?: () => void
}

export default function StatementDelivery({ runId, detailed = false, onViewPdf, onChanged }: StatementDeliveryProps) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  // A cancel or a resend starts following the send again (a new key).
  const [round, setRound] = useState(0)
  const load = useCallback((key: string) => getStatementRun(key.split(':')[0]), [])
  const retryFn = useCallback((key: string) => retryStatementRun(key.split(':')[0]), [])
  const { delivery: run, error, retrying, retry } = useDeliveryPolling<StatementRunDelivery>(`${runId}:${round}`, load, retryFn)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [busyItem, setBusyItem] = useState<string | null>(null)

  if (!run) {
    return error ? <p className="text-sm text-rose-600">{error}</p> : <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
  }

  const pending = run.counts.pending
  const failed = run.counts.failed

  const askCancel = () => setConfirm({
    title: 'Cancel the emails still queued?',
    subtitle: run.periodLabel,
    message: `${pending === 1 ? '1 family has' : `${pending} families have`} not been emailed yet. They won't be; the ones already sent stay sent.`,
    confirmLabel: 'Cancel emails',
    tone: 'danger',
    onConfirm: async () => {
      const res = await cancelStatementRun(run.runId)
      setRound((n) => n + 1)
      showNotification(res.data.cancelled ? `Cancelled ${res.data.cancelled} queued email${res.data.cancelled === 1 ? '' : 's'}` : 'Nothing was left to cancel', 'success')
      onChanged?.()
    },
  })

  const askResend = (f: StatementFamilyDelivery) => setConfirm({
    title: `Resend ${f.familyName}'s statement?`,
    subtitle: run.periodLabel,
    message: 'The same statement, as it was sent, goes again to the family\'s email addresses as they are now.',
    confirmLabel: 'Resend',
    tone: 'warning',
    icon: PaperAirplaneIcon,
    onConfirm: async () => {
      setBusyItem(f.itemId)
      try {
        await resendStatement(run.runId, f.itemId)
        setRound((n) => n + 1)
        showNotification(`Resending to ${f.familyName}`, 'success')
        onChanged?.()
      } finally {
        setBusyItem(null)
      }
    },
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="font-medium text-slate-900">{runDeliveryLine(run.counts, Boolean(run.cancelledAt))}</p>
        {pending > 0 && <span className="inline-flex items-center gap-1.5 text-sm text-slate-500"><ArrowPathIcon className="h-4 w-4 animate-spin" aria-hidden />Sending; you can leave this page</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          {failed > 0 && !run.cancelledAt && (
            <button type="button" className={quietButton} onClick={() => void retry()} disabled={retrying}>
              <ArrowPathIcon className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} /> Retry failed
            </button>
          )}
          {pending > 0 && (
            <button type="button" className={quietButton} onClick={askCancel}>
              <NoSymbolIcon className="h-4 w-4" /> Cancel queued
            </button>
          )}
        </div>
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}
      <ul className="divide-y divide-line rounded-xl border border-line">
        {run.families.map((f) => {
          const label = familyDeliveryLabel(f)
          return (
            <li key={f.itemId} className="flex flex-wrap items-start gap-x-3 gap-y-1 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900">{f.familyName}</p>
                <p className="truncate text-xs text-slate-500">
                  {f.statementStatus === 'owing' ? `Owed ${money(f.owing)}` : 'Paid in full'}
                  {f.recipients.length > 0 && ` · ${f.recipients.map((r) => r.email).join(', ')}`}
                </p>
                {label.detail && <p className={`mt-0.5 text-xs ${label.tone === 'danger' ? 'text-rose-700' : 'text-slate-500'}`}>{label.detail}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className={`text-sm font-medium ${TONE[label.tone]}`} title={f.recipients.find((r) => r.sentAt)?.sentAt ? `Sent ${formatDateTime(f.recipients.find((r) => r.sentAt)?.sentAt)}` : undefined}>{label.text}</span>
                {detailed && onViewPdf && (
                  <button type="button" className={`${linkButton} inline-flex items-center gap-1`} onClick={() => onViewPdf(f, run)}>
                    <DocumentTextIcon className="h-4 w-4" aria-hidden /> PDF
                  </button>
                )}
                {detailed && !run.cancelledAt && f.status !== 'pending' && (
                  <button type="button" className={linkButton} onClick={() => askResend(f)} disabled={busyItem === f.itemId}>Resend</button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <ConfirmActionModal request={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}
