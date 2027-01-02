'use client'
// One student's mark, learning skills and comment: in the sheet, and in the
// dialog that corrects a locked one.

import { useState } from 'react'
import { inputClass, selectClass, textareaClass } from '@/components/shared/modalKit'
import { COMMENT_MAX, LEARNING_SKILLS, SKILL_LEVELS, markProblem, type MarkEntry } from '@/lib/courseMarks'
import type { MarkSheetStudent, SkillLevel } from '@/services/types/highSchool'

interface MarkFieldsProps {
  student: MarkSheetStudent
  entry: MarkEntry
  onChange: (patch: Partial<MarkEntry>) => void
  disabled?: boolean
  /** A locked mark can't go back to following the gradebook. */
  locked?: boolean
}

export default function MarkFields({ student, entry, onChange, disabled, locked }: MarkFieldsProps) {
  const id = `mark-${student.attemptId}${locked ? '-fix' : ''}`
  const wrong = markProblem(entry.mark)
  const follows = !locked && entry.mark.trim() === ''
  // The box keeps what is being typed while it has the cursor: a save in between answers without the space at the end.
  const [typing, setTyping] = useState<string | null>(null)
  return (
    <div className="grid gap-x-4 gap-y-3 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
      <div>
        <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-600">Mark</label>
        <div className="relative">
          <input
            id={id}
            inputMode="text"
            autoComplete="off"
            value={entry.mark}
            placeholder={follows && student.calculated !== null ? String(Math.min(100, Math.round(student.calculated))) : ''}
            disabled={disabled}
            aria-invalid={wrong ? true : undefined}
            aria-describedby={`${id}-note`}
            onChange={(e) => onChange({ mark: e.target.value })}
            className={`${inputClass} !pr-8 text-lg font-semibold tabular-nums placeholder:font-semibold placeholder:text-slate-500`}
          />
          {entry.mark.trim().toUpperCase() !== 'I' && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-500">%</span>}
        </div>
        <p id={`${id}-note`} className={`mt-1 text-xs ${wrong ? 'text-rose-700' : 'text-slate-500'}`}>
          {wrong ?? (student.calculated === null ? 'Nothing in the gradebook yet' : follows ? 'From the gradebook' : `Gradebook: ${student.calculated}%`)}
        </p>
        {!follows && !locked && !disabled && (
          <button type="button" onClick={() => onChange({ mark: '' })} className="mt-0.5 cursor-pointer text-xs font-medium text-accent hover:text-accent-strong">Use the gradebook’s</button>
        )}
      </div>
      <div className="min-w-0">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {LEARNING_SKILLS.map((skill) => (
            <label key={skill.id} className="min-w-0 text-xs font-medium text-slate-600">
              <span className="mb-1 block truncate">{skill.label}</span>
              <select
                value={entry.skills[skill.id] ?? ''}
                disabled={disabled}
                onChange={(e) => onChange({ skills: { ...entry.skills, [skill.id]: (e.target.value || null) as SkillLevel | null } })}
                className={`${selectClass} !px-2.5 !py-2`}
              >
                <option value="">–</option>
                {SKILL_LEVELS.map((l) => <option key={l.id} value={l.id} title={l.label}>{l.id}</option>)}
              </select>
            </label>
          ))}
        </div>
        <label className="mt-3 block text-xs font-medium text-slate-600">
          <span className="mb-1 block">Comment: strengths and next steps</span>
          <textarea rows={2} maxLength={COMMENT_MAX} value={disabled ? entry.comment : typing ?? entry.comment} disabled={disabled} onChange={(e) => { setTyping(e.target.value); onChange({ comment: e.target.value }) }} onBlur={() => setTyping(null)} className={`${textareaClass} font-normal`} />
        </label>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
          {([['esl', 'ESL or ELD'], ['iep', 'IEP']] as const).map(([k, label]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={entry[k]} disabled={disabled} onChange={(e) => onChange({ [k]: e.target.checked })} className="h-4 w-4 cursor-pointer accent-cyan-600" />
              {label}
            </label>
          ))}
        </div>
      </div>
    </div>
  )
}
