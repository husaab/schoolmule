'use client'

// What is reported: away, late or leaving early, which day, when and why.
// The same fields for a parent and for the office; the words that differ are
// passed in.

import { useId } from 'react'
import { Field, FieldRow, inputClass, selectClass, textareaClass } from '@/components/shared/modalKit'
import { MAX_REPORT_NOTE, REPORT_KINDS } from '@/lib/absenceReports'
import type { ReportDraft } from '@/services/types/attendance'

interface ReportFieldsProps {
  draft: ReportDraft
  onChange: (patch: Partial<ReportDraft>) => void
  reasons: readonly { reasonId: string; label: string }[]
  /** An absence needs a reason from the list. */
  needsReason?: boolean
  /** Who reads the note. */
  noteHint: string
  /** The parent portal's amber. */
  parent?: boolean
}

export default function ReportFields({ draft, onChange, reasons, needsReason = false, noteHint, parent = false }: ReportFieldsProps) {
  const id = useId()
  const absent = draft.kind === 'absent'
  const ring = parent ? 'focus-within:ring-amber-600' : 'focus-within:ring-accent'
  const on = parent ? 'bg-amber-100 font-medium text-amber-950' : 'bg-accent-soft font-medium text-accent-strong'
  return (
    <>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-slate-700">What is it?</legend>
        <div className="grid grid-cols-3 gap-2">
          {REPORT_KINDS.map((k) => (
            <label
              key={k.id}
              className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-1.5 py-2 text-center text-sm transition-colors focus-within:ring-2 ${ring} ${draft.kind === k.id ? on : 'bg-fill text-slate-700 hover:bg-slate-200'}`}
            >
              <input type="radio" name={`${id}-kind`} checked={draft.kind === k.id} onChange={() => onChange({ kind: k.id })} className="sr-only" />
              {k.label}
            </label>
          ))}
        </div>
      </fieldset>

      <FieldRow>
        <Field label={absent ? 'First day' : 'Day'} htmlFor={`${id}-from`}>
          <input
            id={`${id}-from`}
            type="date"
            value={draft.from}
            onChange={(e) => onChange({ from: e.target.value, ...((!draft.to || draft.to < e.target.value || draft.to === draft.from) && { to: e.target.value }) })}
            className={inputClass}
          />
        </Field>
        {absent ? (
          <Field label="Last day" htmlFor={`${id}-to`}>
            <input id={`${id}-to`} type="date" value={draft.to} min={draft.from} onChange={(e) => onChange({ to: e.target.value })} className={inputClass} />
          </Field>
        ) : (
          <Field label={draft.kind === 'late' ? 'Arriving around (optional)' : 'Pick-up time'} htmlFor={`${id}-time`}>
            <input id={`${id}-time`} type="time" value={draft.time ?? ''} onChange={(e) => onChange({ time: e.target.value || null })} className={inputClass} />
          </Field>
        )}
      </FieldRow>

      {reasons.length > 0 && (
        <Field label={needsReason && absent ? 'Reason' : 'Reason (optional)'} htmlFor={`${id}-reason`}>
          <select id={`${id}-reason`} value={draft.reasonId ?? ''} onChange={(e) => onChange({ reasonId: e.target.value || null })} className={selectClass}>
            <option value="">{needsReason && absent ? 'Pick a reason' : 'No reason'}</option>
            {reasons.map((r) => (
              <option key={r.reasonId} value={r.reasonId}>{r.label}</option>
            ))}
          </select>
        </Field>
      )}

      <Field label="Note (optional)" htmlFor={`${id}-note`}>
        <textarea
          id={`${id}-note`}
          aria-describedby={`${id}-note-hint`}
          rows={2}
          maxLength={MAX_REPORT_NOTE}
          value={draft.note ?? ''}
          onChange={(e) => onChange({ note: e.target.value })}
          className={textareaClass}
        />
        <p id={`${id}-note-hint`} className="mt-1 text-xs text-slate-600">{noteHint}</p>
      </Field>
    </>
  )
}
