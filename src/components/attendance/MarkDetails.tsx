'use client'

// The reason and staff note of an Absent or Late mark on the roll. Beside the
// name (MarkSummary) it is a small "Add reason", or the reason and note already
// there; the fields open under the row only when asked for, so taking
// attendance stays quick.

import { useId } from 'react'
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
  onDone: () => void
}

const control =
  'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cyan-500 disabled:opacity-60'
const smallButton =
  'shrink-0 cursor-pointer rounded font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50'

interface MarkSummaryProps {
  name: string
  detail: MarkDetail
  reasons: readonly AttendanceReason[]
  disabled: boolean
  onEdit: () => void
}

export function MarkSummary({ name, detail, reasons, disabled, onEdit }: MarkSummaryProps) {
  const reason = reasons.find((r) => r.reasonId === detail.reasonId)
  const has = detail.reasonId !== null || Boolean(detail.note)
  return (
    <span className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2">
      {has && (
        <span className="min-w-0 break-words text-slate-600">
          {detail.reasonId ? (reason ? reasonLine(reason.label, reason.excused) : 'Reason saved') : NO_REASON}
          {detail.note && <>. Staff note: {detail.note}</>}
        </span>
      )}
      <button type="button" disabled={disabled} onClick={onEdit} aria-label={has ? `Edit reason for ${name}` : `Add reason for ${name}`} className={smallButton}>
        {has ? 'Edit' : 'Add reason'}
      </button>
    </span>
  )
}

export default function MarkDetails({ studentId, name, detail, reasons, disabled, onChange, onDone }: MarkDetailsProps) {
  const id = useId()
  return (
    <div className="pb-3 sm:pl-[38px]">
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
          onKeyDown={(e) => e.key === 'Enter' && onDone()}
          className={`${control} sm:flex-1`}
        />
        <button type="button" onClick={onDone} className={`${smallButton} self-end px-1 py-1 text-sm sm:self-auto`}>
          Done
        </button>
      </div>
      <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-600">
        {NOTE_HINT}
      </p>
    </div>
  )
}
