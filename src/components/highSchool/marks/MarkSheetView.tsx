'use client'
// A class's marks for one reporting period. The teacher fills them in and
// submits them; the office returns them with a note, or locks them. The same
// sheet is in the class's Grades tab and in Admin Panel → Course marks.

import { useEffect, useState } from 'react'
import { LockClosedIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import SavedPill from '@/components/gradebook/SavedPill'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, textareaClass } from '@/components/shared/modalKit'
import { useAccess } from '@/hooks/useAccess'
import { SKILL_KEY, STATUS_TONE, attendanceWords, dayWords, entryOf, problemsFor, roleLabel, sameEntry, statusWords } from '@/lib/courseMarks'
import { creditWords } from '@/lib/courses'
import { lockMarks, reopenMarks, submitMarks } from '@/services/highSchoolService'
import type { MarkSheet, MarkSheetStudent } from '@/services/types/highSchool'
import { useNotificationStore } from '@/store/useNotificationStore'
import { wordsOf } from '../words'
import CorrectMarkModal from './CorrectMarkModal'
import LateMarksModal from './LateMarksModal'
import MarkFields from './MarkFields'
import { useMarkSheet } from './useMarkSheet'

interface MarkSheetViewProps {
  classId: string
  periodId: string
  /** The sheet as it stands, for the page's own title. */
  onSheet?: (sheet: MarkSheet) => void
}

export default function MarkSheetView({ classId, periodId, onSheet }: MarkSheetViewProps) {
  const notify = useNotificationStore((s) => s.showNotification)
  const office = useAccess().can('high_school_records')
  const marks = useMarkSheet(classId, periodId)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [returning, setReturning] = useState<string | null>(null)
  const [correcting, setCorrecting] = useState<MarkSheetStudent | null>(null)
  const [adding, setAdding] = useState<MarkSheetStudent | null>(null)
  /** Missing things are named once somebody tries to submit, or when the office has the sheet. */
  const [tried, setTried] = useState(false)
  const { sheet } = marks
  useEffect(() => { if (sheet) onSheet?.(sheet) }, [sheet, onSheet])

  if (!sheet) {
    return marks.error ? (
      <p className="py-10 text-center text-sm text-slate-600">
        {marks.error} <button type="button" onClick={() => void marks.load()} className="cursor-pointer font-medium text-accent hover:text-accent-strong">Try again</button>
      </p>
    ) : <div className="flex justify-center py-24"><Spinner size="lg" /></div>
  }

  const final = sheet.period.role === 'final'
  const editable = sheet.status === 'open' || (sheet.status === 'submitted' && office)
  const showProblems = tried || sheet.status === 'submitted'
  const run = async (act: () => Promise<MarkSheet>, done: string) => {
    setBusy(true)
    try {
      marks.setSheet(await act())
      setTried(false)
      notify(done, 'success')
      return true
    } catch (err) {
      setTried(true)
      await marks.load()
      notify(wordsOf(err, "That didn't work. Try again."), 'error')
      return false
    } finally {
      setBusy(false)
    }
  }
  const saved = async () => {
    if (await marks.saveAll()) return true
    notify("Some marks didn't save. Fix them, then try again.", 'error')
    return false
  }
  const submit = async () => {
    if (await saved()) await run(() => submitMarks(classId, periodId), 'The marks were submitted to the office.')
  }
  const lock = async () => {
    if (!(await saved())) return
    setConfirm({
      title: `Lock ${sheet.class.code}’s marks?`,
      message: final
        ? <>They become each student’s permanent record{sheet.class.isMinistry ? <>, and {creditWords(sheet.class.creditValue).toLowerCase()} goes to everyone with 50% or more</> : ''}.</>
        : <>They are what the {sheet.period.name} report card will say.</>,
      consequences: ['Nobody can type over them, and the gradebook no longer changes them.', 'The office can correct one student at a time, with a reason that is kept.'],
      confirmLabel: 'Lock marks', tone: 'warning',
      onConfirm: async () => { await run(() => lockMarks(classId, periodId), `${sheet.class.code}’s marks are locked.`) },
    })
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-3">
        <p className="min-w-0 flex-1 basis-64 text-sm text-slate-600">
          <span className={`mr-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_TONE[sheet.status]}`}>
            {sheet.status === 'locked' && <LockClosedIcon className="h-3.5 w-3.5" aria-hidden />}
            {statusWords(sheet.status)}
          </span>
          {roleLabel(sheet.period.role)} · marks to {dayWords(sheet.period.endsOn)}
          {sheet.median !== null && <> · class median {sheet.median}%</>}
          <span className="mt-1 block text-slate-500">Learning skills: {SKILL_KEY}.</span>
        </p>
        {editable && <SavedPill status={marks.status} failedCount={marks.failed.length} onRetry={() => void marks.retry()} onDiscard={marks.discard} />}
        <div className="flex flex-wrap gap-2">
          {sheet.status === 'submitted' && (office
            ? <Button type="button" variant="secondary" disabled={busy} onClick={() => setReturning('')}>Return to the teacher</Button>
            : <Button type="button" variant="secondary" disabled={busy} onClick={() => void run(() => reopenMarks(classId, periodId), 'You can change the marks again.')}>Take them back</Button>)}
          {sheet.status === 'open' && <Button type="button" loading={busy} onClick={() => void submit()}>Submit to the office</Button>}
          {sheet.status === 'submitted' && office && <Button type="button" loading={busy} onClick={() => void lock()}>Lock marks</Button>}
        </div>
      </div>

      {!editable && marks.failed.length > 0 && (
        <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">
          What was typed last for {marks.failed.length === 1 ? sheet.students.find((s) => s.attemptId === marks.failed[0].attemptId)?.name ?? 'one student' : `${marks.failed.length} students`} didn’t save. {marks.failed[0].message}{' '}
          <button type="button" onClick={marks.discard} className="cursor-pointer font-medium underline">Leave it out</button>
        </p>
      )}
      {sheet.returnedNote && (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900"><strong>The office returned these marks:</strong> {sheet.returnedNote}</p>
      )}
      {sheet.status === 'submitted' && !office && <p className="mt-4 text-sm text-slate-600">The office has these marks. Take them back to change something before they are locked.</p>}
      {showProblems && sheet.problems.length > 0 && (
        <p role="status" className="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
          {new Set(sheet.problems.map((p) => p.attemptId)).size === 1 ? 'One student still needs something' : `${new Set(sheet.problems.map((p) => p.attemptId)).size} students still need something`}. It is written under each name.
        </p>
      )}
      {sheet.students.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Nobody is taking this class yet. Add students under People.</p>}

      <ul>
        {sheet.students.map((s) => {
          // Once nobody can type here, only what the school holds is shown.
          const entry = editable ? marks.entryFor(s) : entryOf(s)
          const failure = marks.failureOf(s.attemptId)
          // What the server found goes away as soon as the student is being fixed.
          const missing = showProblems && sameEntry(entry, entryOf(s)) ? problemsFor(sheet.problems, s.attemptId) : []
          return (
            <li key={s.attemptId} className={`grid gap-x-6 gap-y-3 border-b border-line py-4 lg:grid-cols-[13rem_minmax(0,1fr)] ${failure ? 'bg-rose-50/40' : ''}`}>
              <div className="min-w-0">
                <p className="font-medium text-slate-900"><bdi>{s.name}</bdi></p>
                <p className="mt-0.5 text-sm text-slate-500">{attendanceWords(s.attendance)}</p>
                {s.waitingFor.length > 0 && sheet.status !== 'locked' && <p className="mt-0.5 text-sm text-slate-500">Nothing yet for {s.waitingFor.join(', ')}</p>}
                {missing.map((m) => <p key={m} className="mt-1 text-sm text-amber-800">{s.name.split(' ')[0]} {m}.</p>)}
                {sheet.status === 'locked' && !s.late && office && (
                  <button type="button" onClick={() => setCorrecting(s)} className="mt-1 cursor-pointer text-sm font-medium text-accent hover:text-accent-strong">Correct…</button>
                )}
              </div>
              {s.late ? (
                <div className="self-center text-sm text-slate-600">
                  <p>Joined after these marks were locked, so nothing is reported for {s.name.split(' ')[0]} yet.{!office && ' The office can add their marks.'}</p>
                  {office && <Button type="button" variant="secondary" onClick={() => setAdding(s)} className="mt-2">Add marks</Button>}
                </div>
              ) : <MarkFields student={s} entry={sheet.status === 'locked' ? { ...entry, mark: s.markCode ?? String(s.mark ?? '') } : entry} onChange={(patch) => marks.change(s, patch)} disabled={!editable || busy} />}
            </li>
          )
        })}
      </ul>

      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
      <LateMarksModal student={adding} sheet={sheet} onClose={() => setAdding(null)} onSaved={(next, name) => { marks.setSheet(next); setAdding(null); notify(`${name}’s marks were added and locked.`, 'success') }} />
      <CorrectMarkModal student={correcting} final={final} onClose={() => setCorrecting(null)} onSaved={(next) => { marks.setSheet(next); setCorrecting(null); notify('The correction was saved.', 'success') }} />
      <Modal isOpen={returning !== null} onClose={() => setReturning(null)} size="md">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void saved().then((ok) => ok && run(() => reopenMarks(classId, periodId, { note: returning?.trim() }), 'The marks are back with the teacher.')).then((ok) => { if (ok) setReturning(null) })
          }}
        >
          <ModalHeader title="Return these marks" subtitle={`${sheet.class.code}, ${sheet.class.teacherName}`} />
          <ModalBody>
            <Field label="What to change" htmlFor="return-note" hint="The teacher sees this above the marks.">
              <textarea id="return-note" rows={3} maxLength={500} value={returning ?? ''} onChange={(e) => setReturning(e.target.value)} className={textareaClass} />
            </Field>
          </ModalBody>
          <ModalFooter>
            <Button type="button" variant="secondary" onClick={() => setReturning(null)}>Cancel</Button>
            <Button type="submit" loading={busy}>Return to the teacher</Button>
          </ModalFooter>
        </form>
      </Modal>
    </div>
  )
}
