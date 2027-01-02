'use client'

// Signs one child in or out, or puts an entry right. A child who arrives late
// can be marked Late on General Attendance in the same step.

import { useEffect, useId, useMemo, useState } from 'react'
import Modal from '@/components/shared/modal'
import { Button, Field, FieldRow, ModalBody, ModalFooter, ModalHeader, inputClass, selectClass, textareaClass } from '@/components/shared/modalKit'
import Segmented from '@/components/shared/Segmented'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { daysWords } from '@/lib/absenceReports'
import { MAX_NOTE, excusedLabel, offeredReasons } from '@/lib/attendanceReasons'
import { getGradeLabel, type GradeValue } from '@/lib/schoolUtils'
import { MAX_COLLECTOR, clockOf, draftOfSignIn, isArrival, markNow, readySignIn } from '@/lib/signIns'
import { createSignIn, getSignInStudent, updateSignIn } from '@/services/attendanceService'
import { getAllStudents } from '@/services/studentService'
import type { AttendanceReason, SignIn, SignInDraft, SignInStudent } from '@/services/types/attendance'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'

/** What the dialog opens on: an entry to change, or a new one, with the child and reason when they are known. */
export type SignInStart = { entry: SignIn } | { direction: SignIn['direction']; student?: { studentId: string; name: string }; reasonId?: string | null }

interface SignInModalProps {
  start: SignInStart | null
  day: string
  today: string
  reasons: readonly AttendanceReason[]
  /** The day's entries so far, by child. */
  entriesOf: Record<string, SignIn[]>
  /** The school also writes to the parents of a child marked Late. */
  tellsLate: boolean
  onClose: () => void
  onDone: () => void
}

function Form({ start, day, today, reasons, entriesOf, tellsLate, onClose, onDone }: SignInModalProps & { start: SignInStart }) {
  const id = useId()
  const notify = useNotificationStore((s) => s.showNotification)
  const school = useUserStore((s) => s.user.school)
  const entry = 'entry' in start ? start.entry : null
  const given = 'entry' in start ? null : start
  const [draft, setDraft] = useState<SignInDraft>(() =>
    entry ? draftOfSignIn(entry) : { day, direction: given!.direction, time: day === today ? clockOf(new Date()) : '', collectedBy: null, reasonId: given!.reasonId ?? null, note: null })
  const [studentId, setStudentId] = useState(entry?.studentId ?? given?.student?.studentId ?? '')
  const [students, setStudents] = useState<{ studentId: string; name: string; grade: GradeValue | null }[] | null>(null)
  const [about, setAbout] = useState<{ studentId: string; info: SignInStudent } | null>(null)
  const [markLate, setMarkLate] = useState(true)
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const picking = !entry && !given?.student
  const change = (patch: Partial<SignInDraft>) => setDraft((d) => ({ ...d, ...patch }))

  useEffect(() => {
    if (!picking || !school) return
    getAllStudents(school).then((res) => setStudents(res.data ?? []), () => setProblem('The students couldn’t be loaded. Close this and try again.'))
  }, [picking, school])
  useEffect(() => {
    if (!studentId) return
    let cancelled = false
    // Only a help: the entry can be written without it.
    getSignInStudent(studentId, day).then((info) => !cancelled && setAbout({ studentId, info }), () => {})
    return () => {
      cancelled = true
    }
  }, [studentId, day])
  const info = about?.studentId === studentId ? about.info : null

  const options = useMemo(
    () =>
      [...(students ?? [])]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => ({ value: s.studentId, label: s.grade === null ? s.name : `${s.name} · Grade ${getGradeLabel(s.grade)}` })),
    [students],
  )
  const name = entry?.studentName ?? given?.student?.name ?? students?.find((s) => s.studentId === studentId)?.name ?? ''
  const leaving = draft.direction === 'out'
  const arrival = !entry && studentId !== '' && isArrival(draft.direction, entriesOf[studentId] ?? [])
  const offersLate = arrival && info?.status !== 'LATE'

  const save = async () => {
    if (!studentId) return setProblem('Pick a student.')
    if (!draft.time) return setProblem('Pick the time.')
    setSaving(true)
    setProblem(null)
    try {
      if (entry) await updateSignIn(entry.entryId, readySignIn(draft))
      else {
        const { marked } = await createSignIn(studentId, readySignIn(draft), offersLate && markLate)
        notify(`${name} is signed ${draft.direction}${marked ? ' and marked Late' : ''}.`, 'success')
      }
      if (entry) notify('The entry was changed.', 'success')
      onDone()
      onClose()
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'That didn’t work. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <ModalHeader title={entry ? 'Change entry' : leaving ? 'Sign out' : 'Sign in'} subtitle={[name, day !== today && daysWords(day, day)].filter(Boolean).join(', ') || undefined} />
      <ModalBody>
        {entry && (
          <Segmented
            label="In or out"
            options={[{ id: 'in', label: 'Came in' }, { id: 'out', label: 'Left' }]}
            value={draft.direction}
            onChange={(direction) => change({ direction })}
          />
        )}
        {picking && (
          <Field label="Student">
            <SearchableSelect
              value={studentId}
              options={options}
              onChange={(picked) => {
                setStudentId(picked)
                setProblem(null)
              }}
              disabled={!students}
              placeholder={students ? 'Pick a student…' : 'Loading students…'}
              searchPlaceholder="Search by name…"
              ariaLabel="Student"
            />
          </Field>
        )}
        <FieldRow>
          <Field label="Time" htmlFor={`${id}-time`}>
            <input id={`${id}-time`} type="time" value={draft.time} onChange={(e) => change({ time: e.target.value })} className={inputClass} />
          </Field>
          {reasons.length > 0 && (
            <Field label="Reason (optional)" htmlFor={`${id}-reason`}>
              <select id={`${id}-reason`} value={draft.reasonId ?? ''} onChange={(e) => change({ reasonId: e.target.value || null })} className={selectClass}>
                <option value="">No reason</option>
                {offeredReasons(reasons, entry?.reasonId ?? null).map((r) => (
                  <option key={r.reasonId} value={r.reasonId}>{`${r.label} (${excusedLabel(r.excused).toLowerCase()})`}</option>
                ))}
              </select>
            </Field>
          )}
        </FieldRow>
        {leaving && (
          <Field label="Collected by (optional)" htmlFor={`${id}-who`}>
            {info && info.collectors.length > 0 && (
              <div role="group" aria-label="Guardians on file" className="mb-2 flex flex-wrap gap-1.5">
                {info.collectors.map((c) => {
                  const on = draft.collectedBy === c.name
                  return (
                    <button
                      key={c.name}
                      type="button"
                      aria-pressed={on}
                      onClick={() => change({ collectedBy: on ? null : c.name })}
                      className={`min-h-10 cursor-pointer rounded-full px-3.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:min-h-9 ${on ? 'bg-accent font-medium text-on-accent' : 'bg-fill text-slate-700 hover:bg-slate-200'}`}
                    >
                      {c.name}{c.relation && ` (${c.relation.toLowerCase()})`}
                    </button>
                  )
                })}
              </div>
            )}
            <input
              id={`${id}-who`}
              type="text"
              autoComplete="off"
              maxLength={MAX_COLLECTOR}
              placeholder="Name"
              value={draft.collectedBy ?? ''}
              onChange={(e) => change({ collectedBy: e.target.value })}
              className={inputClass}
            />
          </Field>
        )}
        <Field label="Note (optional)" htmlFor={`${id}-note`}>
          <textarea id={`${id}-note`} aria-describedby={`${id}-note-hint`} rows={2} maxLength={MAX_NOTE} value={draft.note ?? ''} onChange={(e) => change({ note: e.target.value })} className={textareaClass} />
          <p id={`${id}-note-hint`} className="mt-1 text-xs text-slate-600">Only staff can see this note.</p>
        </Field>
        {offersLate && (
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" checked={markLate} onChange={(e) => setMarkLate(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-accent" />
            <span>
              <span className="block font-medium text-slate-900">Mark Late on General Attendance</span>
              <span className="block text-slate-600">
                {info && markNow(info.status)}
                {tellsLate && day === today && ' Parents hear about a Late mark 10 minutes later.'}
              </span>
            </span>
          </label>
        )}
        {problem && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{problem}</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={saving}>{entry ? 'Save' : leaving ? 'Sign out' : 'Sign in'}</Button>
      </ModalFooter>
    </form>
  )
}

export default function SignInModal(props: SignInModalProps) {
  const { start } = props
  return (
    <Modal isOpen={start !== null} onClose={props.onClose} size="lg" ariaLabel={!start ? undefined : 'entry' in start ? 'Change entry' : start.direction === 'in' ? 'Sign in' : 'Sign out'}>
      {start && <Form {...props} start={start} />}
    </Modal>
  )
}
