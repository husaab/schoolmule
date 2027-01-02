'use client'

// The daily check-in prompt on the dashboard: one Check in button, or "I'm
// not in today" with an optional note. It says whether this device is on
// the school Wi-Fi, and when the office has said the Wi-Fi isn't needed
// today, that check-in works from anywhere. The server times the tap.

import { useState } from 'react'
import { ArrowRightEndOnRectangleIcon, ClipboardDocumentCheckIcon, InformationCircleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { ModalHeader, ModalBody, Field, Button, textareaClass } from '@/components/shared/modalKit'
import { shortDate } from './payPeriodFormat'
import { useStaffCheckInStore, type TapOutcome } from '@/store/useStaffCheckInStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { hhmmLabel, networkLine, wifiFreeDetail } from '@/lib/staffCheckIn'

interface CheckInModalProps {
  isOpen: boolean
  onClose: () => void
  /** The pay day this check-in counts toward, when the school has a pay schedule. */
  payDate?: string | null
}

export default function CheckInModal({ isOpen, onClose, payDate }: CheckInModalProps) {
  // The body mounts each time the window opens, so it starts fresh.
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm" closeOnEscape>
      <CheckInBody onClose={onClose} payDate={payDate} />
    </Modal>
  )
}

function CheckInBody({ onClose, payDate }: Omit<CheckInModalProps, 'isOpen'>) {
  const day = useStaffCheckInStore((s) => s.day)
  const busy = useStaffCheckInStore((s) => s.busy)
  const tap = useStaffCheckInStore((s) => s.tap)
  const absent = useStaffCheckInStore((s) => s.absent)
  const notify = useNotificationStore((s) => s.showNotification)
  const [absentOpen, setAbsentOpen] = useState(false)
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const finish = (outcome: TapOutcome) => {
    if (outcome.ok) {
      notify(outcome.message, 'success')
      onClose()
    } else if (outcome.unavailable) {
      notify(outcome.message, 'info')
      onClose()
    } else if (outcome.message) {
      setProblem(outcome.message)
    }
  }

  const network = day ? networkLine(day) : null
  const expected = day?.expected.time ? `You're expected in at ${hhmmLabel(day.expected.time)}` : null

  return (
    <>
      <ModalHeader
        title="Daily check-in"
        subtitle={payDate ? `Today counts toward pay day ${shortDate(payDate, true)}` : 'Check in now that you are here'}
        icon={ClipboardDocumentCheckIcon}
      />
      <ModalBody>
        {day?.wifiFree && (
          <div className="flex gap-3 rounded-xl border border-sky-100 bg-sky-50/80 px-4 py-3 text-sm text-sky-900">
            <InformationCircleIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-sky-500" />
            <div>
              <p className="font-medium">Wi-Fi not needed today</p>
              <p className="mt-0.5 text-sky-800/90">{wifiFreeDetail(day.wifiFree)}</p>
            </div>
          </div>
        )}
        {network && !day?.wifiFree && (
          <p className={`text-sm ${network.tone === 'good' ? 'text-emerald-700' : 'text-amber-700'}`}>{network.text}</p>
        )}

        {!absentOpen ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={async () => finish(await tap('in'))}
              className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-6 transition-colors hover:border-emerald-300 hover:bg-emerald-100 cursor-pointer disabled:opacity-50 active:scale-[0.98]"
            >
              <ArrowRightEndOnRectangleIcon className="h-12 w-12 text-emerald-500" />
              <span className="text-base font-semibold text-emerald-700">{busy ? 'Checking in…' : 'Check in'}</span>
              {expected && <span className="text-xs text-emerald-700/80">{expected}</span>}
            </button>
            {problem && <p className="text-sm text-rose-600" role="alert">{problem}</p>}
            <div className="flex items-center justify-between gap-3 text-sm">
              {day?.canMarkAbsent !== false ? (
                <button type="button" onClick={() => { setProblem(null); setAbsentOpen(true) }} className="font-medium text-slate-500 hover:text-slate-800 cursor-pointer">
                  I&apos;m not in today
                </button>
              ) : <span />}
              <button type="button" onClick={onClose} disabled={busy} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                I&apos;ll check in later
              </button>
            </div>
          </>
        ) : (
          <>
            <Field label="Note" htmlFor="checkin-absent-note" hint="Optional. The office sees it with your day.">
              <textarea
                id="checkin-absent-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Sick today"
                rows={2}
                maxLength={300}
                className={textareaClass}
                autoFocus
              />
            </Field>
            {problem && <p className="text-sm text-rose-600" role="alert">{problem}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAbsentOpen(false)} disabled={busy}>Back</Button>
              <Button variant="danger" loading={busy} onClick={async () => finish(await absent(note.trim() || null))}>
                Mark me absent today
              </Button>
            </div>
          </>
        )}
      </ModalBody>
    </>
  )
}
