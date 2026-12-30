'use client'

// One family's statement as it will go: the server's PDF beside the email
// (to, subject, message), Previous and Next through the list, Download PDF,
// and "Send a test to me" (only ever to the person signed in).

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDownTrayIcon, ChevronLeftIcon, ChevronRightIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { useNotificationStore } from '@/store/useNotificationStore'
import {
  downloadStatement,
  previewStatementEmail,
  sendTestStatement,
  statementFilePath,
} from '@/services/tuitionStatementsService'
import type { StatementEmailPreview, StatementPeriodInput, StatementRow } from '@/services/types/tuitionStatements'
import { errorMessage } from '../format'
import { FlagTag, PdfFrame, StatusAmount } from './statementsUi'

interface StatementPreviewModalProps {
  rows: StatementRow[]
  index: number | null
  onIndex: (i: number | null) => void
  period: StatementPeriodInput
  words: { subject: string; body: string }
}

export default function StatementPreviewModal({ rows, index, onIndex, period, words }: StatementPreviewModalProps) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const row = index === null ? null : rows[index] ?? null
  const [email, setEmail] = useState<StatementEmailPreview | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const [downloading, setDownloading] = useState(false)

  // A family that gets no statement gets no email either: nothing to fetch.
  const familyId = row?.included ? row.familyId : null
  const { from, to, includeEarlier } = period
  useEffect(() => {
    if (!familyId) return undefined
    let cancelled = false
    setEmail(null)
    setEmailError(null)
    previewStatementEmail(familyId, { from, to, includeEarlier, subject: words.subject, body: words.body }).then(
      (res) => { if (!cancelled) setEmail(res.data) },
      (err: unknown) => { if (!cancelled) setEmailError(errorMessage(err, 'Could not show the email')) },
    )
    return () => { cancelled = true }
  }, [familyId, from, to, includeEarlier, words.subject, words.body])

  useEffect(() => {
    if (index === null) return undefined
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) return
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1)
      if (e.key === 'ArrowRight' && index < rows.length - 1) onIndex(index + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, rows.length, onIndex])

  if (!row || index === null) return <Modal isOpen={false} onClose={() => onIndex(null)}><span /></Modal>

  const pdfPath = statementFilePath(row.familyId, period)

  const download = async () => {
    setDownloading(true)
    try {
      await downloadStatement(statementFilePath(row.familyId, period, 'pdf', true))
    } catch (err) {
      showNotification(errorMessage(err, 'Could not download the statement'), 'error')
    } finally {
      setDownloading(false)
    }
  }

  const sendTest = async () => {
    setTesting(true)
    try {
      const res = await sendTestStatement(row.familyId, { ...period, subject: words.subject, body: words.body })
      showNotification(`Test sent to ${res.data.to}`, 'success')
    } catch (err) {
      showNotification(errorMessage(err, 'Could not send the test'), 'error')
    } finally {
      setTesting(false)
    }
  }

  return (
    <Modal isOpen onClose={() => onIndex(null)} size="4xl" fullScreenOnMobile maxHeightClass="max-h-[94vh]">
      <ModalHeader
        title={row.name}
        subtitle={`Statement ${index + 1} of ${rows.length}`}
        actions={(
          <>
            <button type="button" aria-label="Previous family" disabled={index === 0} onClick={() => onIndex(index - 1)} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-fill text-slate-700 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40">
              <ChevronLeftIcon className="h-5 w-5" />
            </button>
            <button type="button" aria-label="Next family" disabled={index >= rows.length - 1} onClick={() => onIndex(index + 1)} className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-fill text-slate-700 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40">
              <ChevronRightIcon className="h-5 w-5" />
            </button>
          </>
        )}
      />
      <div className="grid gap-5 px-6 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {row.included ? (
          <PdfFrame path={pdfPath} title={`${row.name} statement`} className="h-[62vh] min-h-[420px]" />
        ) : (
          <div className="flex h-[62vh] min-h-[420px] flex-col items-center justify-center gap-2 rounded-xl border border-line bg-slate-50 p-6 text-center">
            <p className="font-medium text-slate-900">No statement for this family</p>
            <p className="max-w-sm text-sm text-slate-500">
              {row.reason === 'UNLINKED'
                ? 'It isn\u2019t linked to a QuickBooks customer, so there is nothing to show. Link it on the Tuition page.'
                : 'Nothing was billed to it in this period. Turn on "Include unpaid balances" to add what it still owes from earlier months.'}
            </p>
          </div>
        )}
        <aside className="space-y-4">
          <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
            <div className="text-sm text-slate-600">
              {row.students.map((s) => <div key={s.name}>{s.name}{s.grade ? ` · ${s.grade}` : ''}</div>)}
            </div>
            <StatusAmount status={row.status} owing={row.owing} credit={row.credit} included={row.included} earlierUnpaid={row.flags.some((f) => f.code === 'EARLIER_BALANCE')} />
          </div>
          {row.flags.length > 0 && (
            <div className="flex flex-wrap gap-1">{row.flags.map((f) => <FlagTag key={f.code} flag={f} />)}</div>
          )}
          <section aria-label="Email">
            <h3 className="text-sm font-semibold text-slate-900">Email</h3>
            {!row.included && <p className="mt-2 text-sm text-slate-500">No email goes to this family for this period.</p>}
            {row.included && emailError && <p className="mt-2 text-sm text-rose-600">{emailError}</p>}
            {row.included && !email && !emailError && <div className="mt-2 h-40 animate-pulse rounded-xl bg-slate-100" />}
            {row.included && email && (
              <dl className="mt-2 space-y-2 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">To</dt>
                  <dd className="text-slate-900">
                    {email.to.length ? email.to.join(', ') : (
                      <span>
                        No email address.{' '}
                        <Link href={`/finance/tuition?family=${encodeURIComponent(row.familyId)}`} className="font-medium text-accent hover:text-accent-strong">Add one in the family</Link>
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Subject</dt>
                  <dd className="font-medium text-slate-900">{email.subject}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Message</dt>
                  <dd className="whitespace-pre-wrap rounded-xl border border-line bg-white px-3 py-2.5 text-slate-700">{email.text}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Attached</dt>
                  <dd className="text-slate-700">{email.fileName}</dd>
                </div>
              </dl>
            )}
          </section>
        </aside>
      </div>
      <ModalFooter>
        <Button variant="secondary" onClick={download} loading={downloading} disabled={!row.included}>
          <ArrowDownTrayIcon className="h-4 w-4" /> Download PDF
        </Button>
        <Button variant="secondary" onClick={sendTest} loading={testing} disabled={!row.included}>
          <PaperAirplaneIcon className="h-4 w-4" /> Send a test to me
        </Button>
        <Button onClick={() => onIndex(null)}>Done</Button>
      </ModalFooter>
    </Modal>
  )
}
