'use client'
// Adds or edits a reporting period: its dates, and what it is for semester
// and full-year courses.

import { useState } from 'react'
import { CalendarDaysIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, FieldRow, ModalBody, ModalFooter, ModalHeader, inputClass, selectClass } from '@/components/shared/modalKit'
import { ROLES, periodProblem } from '@/lib/courseMarks'
import { createReportingPeriod, updateReportingPeriod } from '@/services/highSchoolService'
import type { PeriodRole, ReportingPeriod, ReportingPeriodInput } from '@/services/types/highSchool'
import type { TermPayload } from '@/services/types/term'
import { wordsOf } from '../words'

interface PeriodModalProps {
  /** The period to edit, or null to add one. */
  period: ReportingPeriod | null
  terms: TermPayload[]
  onClose: () => void
  onSaved: (period: ReportingPeriod, done: string) => void
}

const day = (value: string) => value.slice(0, 10)

function PeriodForm({ period, terms, onClose, onSaved }: PeriodModalProps) {
  const [draft, setDraft] = useState<ReportingPeriodInput>(() => (period
    ? { name: period.name, termId: period.termId, startsOn: period.startsOn, endsOn: period.endsOn, issuedOn: period.issuedOn, semesterRole: period.semesterRole, fullYearRole: period.fullYearRole }
    : { name: '', termId: '', startsOn: '', endsOn: '', issuedOn: '', semesterRole: 'interim', fullYearRole: 'none' }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (change: Partial<ReportingPeriodInput>) => { setError(null); setDraft((d) => ({ ...d, ...change })) }
  const problem = periodProblem(draft)
  // Locked marks stand for these dates.
  const fixed = (period?.locked ?? 0) > 0

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (problem) return
    setBusy(true)
    try {
      const saved = period ? await updateReportingPeriod(period.periodId, draft) : await createReportingPeriod(draft)
      onSaved(saved, period ? `${saved.name} was saved.` : `${saved.name} was added.`)
    } catch (err) {
      setError(wordsOf(err, "The reporting period couldn't be saved. Try again."))
      setBusy(false)
    }
  }
  const roleField = (key: 'semesterRole' | 'fullYearRole', label: string) => (
    <Field label={label} htmlFor={`period-${key}`}>
      <select id={`period-${key}`} value={draft[key]} disabled={fixed} onChange={(e) => set({ [key]: e.target.value as PeriodRole })} className={selectClass}>
        {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
      </select>
    </Field>
  )
  const dateField = (key: 'startsOn' | 'endsOn' | 'issuedOn', label: string, hint?: string) => (
    <Field label={label} htmlFor={`period-${key}`} required hint={hint}>
      <input id={`period-${key}`} type="date" value={draft[key]} disabled={fixed && key !== 'issuedOn'} onChange={(e) => set({ [key]: e.target.value })} className={inputClass} />
    </Field>
  )
  return (
    <form onSubmit={save}>
      <ModalHeader title={period ? 'Edit the reporting period' : 'Add a reporting period'} subtitle="When high school marks are due and report cards go home." icon={CalendarDaysIcon} />
      <ModalBody>
        {fixed && <p className="text-sm text-slate-600">Marks are locked in this period, so only its name and the day report cards go home can change.</p>}
        <FieldRow>
          <Field label="Name" htmlFor="period-name" required>
            <input id="period-name" value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} className={inputClass} placeholder="e.g. Semester 1 Midterm" />
          </Field>
          <Field label="Term" htmlFor="period-term" required>
            <select
              id="period-term"
              value={draft.termId}
              disabled={fixed}
              onChange={(e) => {
                const term = terms.find((t) => t.termId === e.target.value)
                // The term's own days, until somebody has typed theirs.
                set({ termId: e.target.value, ...(term && !draft.startsOn && !draft.endsOn && { startsOn: day(term.startDate), endsOn: day(term.endDate) }) })
              }}
              className={selectClass}
            >
              <option value="" disabled>Select term</option>
              {terms.map((t) => <option key={t.termId} value={t.termId}>{t.name}</option>)}
            </select>
          </Field>
        </FieldRow>
        <FieldRow>
          {dateField('startsOn', 'First day it covers')}
          {dateField('endsOn', 'Last day it covers', 'Attendance counts up to this day.')}
        </FieldRow>
        <FieldRow>
          {dateField('issuedOn', 'Report cards go home')}
        </FieldRow>
        <FieldRow>
          {roleField('semesterRole', 'For semester courses')}
          {roleField('fullYearRole', 'For full-year courses')}
        </FieldRow>
        <p className="text-sm text-slate-500">A final mark is the one that goes on the student’s record and gives the credit. Each course has one.</p>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{error}</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={busy} disabled={Boolean(problem)} title={problem ?? undefined}>{period ? 'Save' : 'Add period'}</Button>
      </ModalFooter>
    </form>
  )
}

export default function PeriodModal({ isOpen, ...rest }: PeriodModalProps & { isOpen: boolean }) {
  return (
    <Modal isOpen={isOpen} onClose={rest.onClose} size="lg">
      {isOpen && <PeriodForm {...rest} />}
    </Modal>
  )
}
