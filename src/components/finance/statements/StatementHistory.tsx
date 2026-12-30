'use client'

// Every send this school year: the period, who sent it and when, how many
// families, what they owed between them then, and where the emails are.
// Opening one shows each family with its PDF as it was sent, Resend, Retry,
// Cancel for what is still queued, and Remove (from the history) once done.

import React, { useCallback, useEffect, useState } from 'react'
import { ArrowDownTrayIcon, ClockIcon, TrashIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import EmptyState from '@/components/ui/EmptyState'
import { useNotificationStore } from '@/store/useNotificationStore'
import {
  downloadStatement,
  listStatementRuns,
  removeStatementRun,
  sentStatementFilePath,
} from '@/services/tuitionStatementsService'
import type { StatementFamilyDelivery, StatementRunDelivery, StatementRunSummary } from '@/services/types/tuitionStatements'
import { money, runDeliveryLine } from '@/lib/tuitionStatements'
import ConfirmActionModal, { type ConfirmRequest } from '../ConfirmActionModal'
import { errorMessage, formatDateTime } from '../format'
import StatementDelivery from './StatementDelivery'
import { PdfFrame, card } from './statementsUi'

/** "3 owing $1,950, 8 paid in full", leaving out a side that is zero. */
const runSplit = (run: StatementRunSummary) => [
  run.owingCount ? `${run.owingCount} owing ${money(run.totalOwing)}` : '',
  run.paidCount ? `${run.paidCount} paid in full` : '',
].filter(Boolean).join(', ')

export default function StatementHistory({ version }: { version: number }) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [runs, setRuns] = useState<StatementRunSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<StatementRunSummary | null>(null)
  const [pdf, setPdf] = useState<{ family: StatementFamilyDelivery; run: StatementRunDelivery } | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [downloading, setDownloading] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await listStatementRuns()
      setRuns(res.data)
      setError(null)
    } catch (err) {
      setError(errorMessage(err, 'Could not load the history'))
    }
  }, [])

  useEffect(() => { void load() }, [load, version])

  const askRemove = (run: StatementRunSummary) => setConfirm({
    title: 'Remove this send from the history?',
    subtitle: `${run.periodLabel} · ${formatDateTime(run.createdAt)}`,
    message: 'The families keep the emails they got. The send and its statements leave this list.',
    confirmLabel: 'Remove',
    tone: 'danger',
    icon: TrashIcon,
    onConfirm: async () => {
      await removeStatementRun(run.runId)
      setOpen(null)
      showNotification('Removed from the history', 'success')
      await load()
    },
  })

  if (error && !runs) {
    return <p className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
  }
  if (!runs) {
    return <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100" />)}</div>
  }
  if (runs.length === 0) {
    return (
      <EmptyState
        icon={ClockIcon}
        title="No statements sent this school year"
        description="Each send shows here, with every family's statement as it was sent and where its emails are."
      />
    )
  }

  return (
    <>
      <ul className={`${card} divide-y divide-line`}>
        {runs.map((run) => (
          <li key={run.runId}>
            <button type="button" onClick={() => setOpen(run)} className="flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:px-5">
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-slate-900">{run.periodLabel}</span>
                <span className="block text-sm text-slate-500">
                  {formatDateTime(run.createdAt)}{run.createdByName ? ` · ${run.createdByName}` : ''}
                </span>
              </span>
              <span className="text-sm text-slate-600">
                {run.familyCount} {run.familyCount === 1 ? 'family' : 'families'} · {run.owingCount ? `${money(run.totalOwing)} owing then` : 'all paid in full then'}
              </span>
              <span className={`w-full text-sm sm:w-auto ${run.counts.failed ? 'text-rose-700' : run.counts.pending ? 'text-slate-500' : 'text-emerald-700'}`}>
                {runDeliveryLine(run.counts, Boolean(run.cancelledAt))}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Modal isOpen={!!open} onClose={() => { setOpen(null); void load() }} size="2xl" fullScreenOnMobile>
        {open && (
          <>
            <ModalHeader
              title={open.periodLabel}
              subtitle={`Sent ${formatDateTime(open.createdAt)}${open.createdByName ? ` by ${open.createdByName}` : ''} · ${runSplit(open)}`}
            />
            <ModalBody>
              <StatementDelivery runId={open.runId} detailed onViewPdf={(family, run) => setPdf({ family, run })} onChanged={() => void load()} />
            </ModalBody>
            <ModalFooter>
              <Button
                variant="secondary"
                onClick={() => askRemove(open)}
                disabled={runs.find((r) => r.runId === open.runId)?.counts.pending ? true : false}
                title="Remove this send from the history (once nothing is queued)"
              >
                <TrashIcon className="h-4 w-4" /> Remove from history
              </Button>
              <Button onClick={() => { setOpen(null); void load() }}>Done</Button>
            </ModalFooter>
          </>
        )}
      </Modal>

      <Modal isOpen={!!pdf} onClose={() => setPdf(null)} size="4xl" fullScreenOnMobile maxHeightClass="max-h-[94vh]">
        {pdf && (
          <>
            <ModalHeader title={pdf.family.familyName} subtitle={`As sent · ${pdf.run.periodLabel}`} />
            <div className="px-6 py-5">
              <PdfFrame path={sentStatementFilePath(pdf.run.runId, pdf.family.itemId)} title={`${pdf.family.familyName} statement as sent`} className="h-[66vh] min-h-[420px]" />
            </div>
            <ModalFooter>
              <Button
                variant="secondary"
                loading={downloading}
                onClick={async () => {
                  setDownloading(true)
                  try {
                    await downloadStatement(sentStatementFilePath(pdf.run.runId, pdf.family.itemId, 'pdf', true))
                  } catch (err) {
                    showNotification(errorMessage(err, 'Could not download the statement'), 'error')
                  } finally {
                    setDownloading(false)
                  }
                }}
              >
                <ArrowDownTrayIcon className="h-4 w-4" /> Download PDF
              </Button>
              <Button onClick={() => setPdf(null)}>Done</Button>
            </ModalFooter>
          </>
        )}
      </Modal>

      <ConfirmActionModal request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}
