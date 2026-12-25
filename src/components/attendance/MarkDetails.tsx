'use client'

// The reason and staff note under an Absent or Late mark on the roll. Closed
// until it is asked for, so taking attendance stays as quick as before: a
// small "Add reason" button, or the reason and note already there.

import { useId, useState } from 'react'
import { PencilSquareIcon, PlusIcon } from '@heroicons/react/20/solid'
import { MAX_NOTE, NOTE_HINT, NO_REASON, excusedLabel, offeredReasons, reasonLine } from '@/lib/attendanceReasons'
import type { MarkDetail } from '@/lib/attendanceRoll'
import type { AttendanceReason } from '@/services/types/attendance'

interface MarkDetailsProps {
  studentId: string
  name: string
  detail: MarkDetail
  reasons: readonly AttendanceReason[]
  disabled: boolean
  onChange: (studentId: string, patch: Partial<MarkDetail>) => void
}

const control =
  'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cyan-500 disabled:opacity-60'
const smallButton =
  'inline-flex flex-shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-cyan-800 transition-colors hover:bg-white/80 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-50'

export default function MarkDetails({ studentId, name, detail, reasons, disabled, onChange }: MarkDetailsProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const reason = reasons.find((r) => r.reasonId === detail.reasonId)
  const has = detail.reasonId !== null || Boolean(detail.note)

  if (!open) {
    return (
      <div className="flex min-w-0 items-start gap-2 sm:pl-12">
        {has && (
          <p className="min-w-0 flex-1 py-1 text-sm text-slate-700">
            <span className="font-medium">{detail.reasonId ? (reason ? reasonLine(reason.label, reason.excused) : 'Reason saved') : NO_REASON}</span>
            {detail.note && <span className="block break-words text-slate-600">Staff note: {detail.note}</span>}
          </p>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen(true)}
          aria-label={has ? `Edit reason for ${name}` : `Add reason for ${name}`}
          className={`${smallButton} ${has ? '' : '-ml-2'}`}
        >
          {has ? <PencilSquareIcon className="h-4 w-4" aria-hidden /> : <PlusIcon className="h-4 w-4" aria-hidden />}
          {has ? 'Edit' : 'Add reason'}
        </button>
      </div>
    )
  }

  return (
    <div className="sm:pl-12">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <select
          autoFocus
          aria-label={`Reason for ${name}`}
          value={detail.reasonId ?? ''}
          disabled={disabled}
          onChange={(e) => onChange(studentId, { reasonId: e.target.value || null })}
          className={`${control} cursor-pointer sm:w-64`}
        >
          <option value="">{NO_REASON}</option>
          {offeredReasons(reasons, detail.reasonId).map((r) => (
            <option key={r.reasonId} value={r.reasonId}>
              {r.label} ({excusedLabel(r.excused).toLowerCase()})
            </option>
          ))}
        </select>
        <input
          type="text"
          aria-label={`Staff note for ${name}`}
          aria-describedby={`${id}-hint`}
          placeholder="Staff note (optional)"
          maxLength={MAX_NOTE}
          value={detail.note ?? ''}
          disabled={disabled}
          onChange={(e) => onChange(studentId, { note: e.target.value || null })}
          onKeyDown={(e) => e.key === 'Enter' && setOpen(false)}
          className={`${control} sm:flex-1`}
        />
        <button type="button" onClick={() => setOpen(false)} className={`${smallButton} self-end sm:self-auto`}>
          Done
        </button>
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-600">
        {NOTE_HINT}
      </p>
    </div>
  )
}
