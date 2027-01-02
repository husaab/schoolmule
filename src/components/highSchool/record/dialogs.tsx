'use client'
// The dialogs of a student's High school tab. Each changes one thing on the
// record and answers the whole record back.

import { useEffect, useState } from 'react'
import Spinner from '@/components/Spinner'
import Modal from '@/components/shared/modal'
import Segmented from '@/components/shared/Segmented'
import { Button, Field, FieldRow, ModalBody, ModalFooter, ModalHeader, inputClass, selectClass, textareaClass } from '@/components/shared/modalKit'
import { dayWords } from '@/lib/courseMarks'
import { canWithdraw, correctionWords, priorDraft, priorInput, priorProblem, wholeMark } from '@/lib/highSchoolRecord'
import {
  addCommunityHours, addPriorCredit, decideLeaving, getCorrections, saveRecordDetails, setCountsAs, setRequirement, setTranscriptNotes, updateCommunityHours, updatePriorCredit,
} from '@/services/highSchoolService'
import type { CommunityHours, CourseAttempt, HighSchoolRecord, RecordCorrection, RequirementId } from '@/services/types/highSchool'
import RecordDialog from './RecordDialog'

interface DialogProps {
  data: HighSchoolRecord
  onClose: () => void
  onSaved: (record: HighSchoolRecord) => void
}
const nameOf = (a: CourseAttempt) => (a.code ? `${a.code} ${a.title}` : a.title)

/** A course from another Ontario school, or credits granted for schooling elsewhere. */
export function PriorCreditDialog({ data, attempt, onClose, onSaved }: DialogProps & { attempt: CourseAttempt | null }) {
  const [draft, setDraft] = useState(() => priorDraft(attempt))
  const set = (change: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...change }))
  const equivalent = draft.source === 'equivalent'
  return (
    <RecordDialog
      title={attempt ? 'Edit these credits' : 'Add credits from before'}
      subtitle="Credits this student earned or was granted before coming here, or outside your school."
      size="lg"
      saveLabel={attempt ? 'Save' : 'Add'}
      problem={priorProblem(draft)}
      onClose={onClose}
      onSaved={onSaved}
      onSave={() => (attempt ? updatePriorCredit(data.studentId, attempt.attemptId, priorInput(draft)) : addPriorCredit(data.studentId, priorInput(draft)))}
    >
      {!attempt && (
        <Segmented label="Kind of credit" value={draft.source} onChange={(source) => set({ source })} options={[{ id: 'transfer', label: 'Ontario course' }, { id: 'equivalent', label: 'Equivalent credits' }]} className="w-full sm:w-auto" />
      )}
      <p className="text-sm text-slate-500">
        {equivalent
          ? 'For schooling outside Ontario, or at a school that can’t grant credits. The principal decides how many credits it is worth, as one number.'
          : 'One course from the student’s Ontario transcript, as it is written there.'}
      </p>
      {equivalent ? (
        <FieldRow>
          <Field label="Credits granted" htmlFor="prior-credits" required>
            <input id="prior-credits" inputMode="decimal" value={draft.credits} onChange={(e) => set({ credits: e.target.value })} className={inputClass} placeholder="e.g. 8" />
          </Field>
          <Field label="Of those, compulsory" htmlFor="prior-compulsory" hint="They fill the compulsory requirements first.">
            <input id="prior-compulsory" inputMode="decimal" value={draft.compulsoryCredits} onChange={(e) => set({ compulsoryCredits: e.target.value })} className={inputClass} placeholder="0" />
          </Field>
        </FieldRow>
      ) : (
        <>
          <FieldRow>
            <Field label="Course code" htmlFor="prior-code" required>
              <input id="prior-code" value={draft.code} maxLength={6} disabled={Boolean(attempt)} onChange={(e) => set({ code: e.target.value.toUpperCase() })} className={inputClass} placeholder="ENG2D" />
            </Field>
            <Field label="Mark" htmlFor="prior-mark" required>
              <input id="prior-mark" inputMode="numeric" value={draft.mark} onChange={(e) => set({ mark: e.target.value })} className={inputClass} placeholder="0 to 100" />
            </Field>
          </FieldRow>
          <FieldRow>
            <Field label="Name" htmlFor="prior-title" hint="Left blank, it is the Ministry’s own name.">
              <input id="prior-title" value={draft.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} className={inputClass} />
            </Field>
            <Field label="Credits" htmlFor="prior-worth" hint="Left blank, what the course is usually worth.">
              <input id="prior-worth" inputMode="decimal" value={draft.credits} onChange={(e) => set({ credits: e.target.value })} className={inputClass} />
            </Field>
          </FieldRow>
        </>
      )}
      <FieldRow>
        <Field label={equivalent ? 'Granted on' : 'Completed on'} htmlFor="prior-day" required>
          <input id="prior-day" type="date" value={draft.completedOn} onChange={(e) => set({ completedOn: e.target.value })} className={inputClass} />
        </Field>
        <Field label="School" htmlFor="prior-school">
          <input id="prior-school" value={draft.otherSchool} maxLength={120} onChange={(e) => set({ otherSchool: e.target.value })} className={inputClass} />
        </Field>
      </FieldRow>
      {!equivalent && (
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
          <input type="checkbox" checked={draft.online} onChange={(e) => set({ online: e.target.checked })} className="h-4 w-4 cursor-pointer accent-cyan-600" /> Taken online
        </label>
      )}
    </RecordDialog>
  )
}

export function HoursDialog({ data, entry, onClose, onSaved }: DialogProps & { entry: CommunityHours | null }) {
  const [draft, setDraft] = useState({ doneOn: entry?.doneOn ?? '', hours: entry ? String(entry.hours) : '', activity: entry?.activity ?? '', organization: entry?.organization ?? '' })
  const set = (change: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...change }))
  const hours = Number(draft.hours)
  const problem = !draft.doneOn ? 'Enter the day it was done.' : !(draft.hours.trim() && hours > 0 && hours <= 500) ? 'Enter how many hours, such as 2.5.' : !draft.activity.trim() ? 'Say what the student did.' : null
  const body = { doneOn: draft.doneOn, hours, activity: draft.activity.trim(), organization: draft.organization.trim() }
  return (
    <RecordDialog
      title={entry ? 'Edit community hours' : 'Add community hours'}
      saveLabel={entry ? 'Save' : 'Add'}
      problem={problem}
      onClose={onClose}
      onSaved={onSaved}
      onSave={() => (entry ? updateCommunityHours(data.studentId, entry.entryId, body) : addCommunityHours(data.studentId, body))}
    >
      <FieldRow>
        <Field label="Day" htmlFor="hours-day" required><input id="hours-day" type="date" value={draft.doneOn} onChange={(e) => set({ doneOn: e.target.value })} className={inputClass} /></Field>
        <Field label="Hours" htmlFor="hours-count" required><input id="hours-count" inputMode="decimal" value={draft.hours} onChange={(e) => set({ hours: e.target.value })} className={inputClass} /></Field>
      </FieldRow>
      <Field label="What they did" htmlFor="hours-what" required><input id="hours-what" value={draft.activity} maxLength={200} onChange={(e) => set({ activity: e.target.value })} className={inputClass} placeholder="e.g. Sorted donations" /></Field>
      <Field label="Where" htmlFor="hours-where"><input id="hours-where" value={draft.organization} maxLength={120} onChange={(e) => set({ organization: e.target.value })} className={inputClass} placeholder="e.g. Neighbourhood food bank" /></Field>
    </RecordDialog>
  )
}

/** Literacy, financial literacy or online learning: how it was met. */
export function RequirementDialog({ data, requirement, label, onClose, onSaved }: DialogProps & { requirement: RequirementId; label: string }) {
  const now = data.requirements[requirement]
  const [draft, setDraft] = useState({ how: now?.how ?? '', metOn: now?.metOn ?? '', mark: now?.mark == null ? '' : String(now.mark), note: now?.note ?? '' })
  const set = (change: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...change }))
  const hasMark = draft.how === 'modules' || draft.how === 'course'
  const problem = !draft.how && !now ? 'Choose how it was met.' : hasMark && draft.mark.trim() && !wholeMark(draft.mark) ? 'A mark is a whole number from 0 to 100.' : null
  return (
    <RecordDialog
      title={label}
      subtitle="What the principal recorded for this student."
      problem={problem}
      onClose={onClose}
      onSaved={onSaved}
      onSave={() => setRequirement(data.studentId, requirement, draft.how ? { how: draft.how, metOn: draft.metOn || null, mark: hasMark && draft.mark.trim() ? Number(draft.mark) : null, note: draft.note.trim() } : { how: null })}
    >
      <Field label="How it was met" htmlFor="req-how">
        <select id="req-how" value={draft.how} onChange={(e) => set({ how: e.target.value })} className={selectClass}>
          <option value="">Not met yet</option>
          {Object.entries(data.options.methods[requirement]).map(([id, words]) => <option key={id} value={id}>{words}</option>)}
        </select>
      </Field>
      {draft.how && (
        <>
          <FieldRow>
            <Field label="Date" htmlFor="req-day"><input id="req-day" type="date" value={draft.metOn} onChange={(e) => set({ metOn: e.target.value })} className={inputClass} /></Field>
            {hasMark && <Field label="Mark" htmlFor="req-mark"><input id="req-mark" inputMode="numeric" value={draft.mark} onChange={(e) => set({ mark: e.target.value })} className={inputClass} /></Field>}
          </FieldRow>
          <Field label="Note" htmlFor="req-note"><input id="req-note" value={draft.note} maxLength={300} onChange={(e) => set({ note: e.target.value })} className={inputClass} /></Field>
        </>
      )}
    </RecordDialog>
  )
}

/** The student left a class: a withdrawal a transcript shows, or nothing. */
export function LeavingDialog({ data, attempt, onClose, onSaved }: DialogProps & { attempt: CourseAttempt }) {
  const shows = canWithdraw(attempt)
  const [as, setAs] = useState<'withdrawn' | 'void'>(attempt.status === 'withdrawn' ? 'withdrawn' : 'void')
  const [mark, setMark] = useState(attempt.mark === null ? '' : String(attempt.mark))
  const [reason, setReason] = useState(attempt.reason ?? '')
  return (
    <RecordDialog
      title={`Leaving ${attempt.code ?? attempt.title}`}
      subtitle={attempt.endedOn ? `${data.name} left the class on ${dayWords(attempt.endedOn)}.` : undefined}
      problem={as === 'withdrawn' && !wholeMark(mark) ? 'Enter the mark the student had that day, 0 to 100.' : null}
      onClose={onClose}
      onSaved={onSaved}
      onSave={() => decideLeaving(data.studentId, attempt.attemptId, { as, ...(as === 'withdrawn' && { mark: Number(mark) }), reason: reason.trim() })}
    >
      {shows ? (
        <fieldset className="space-y-2.5">
          <legend className="mb-1.5 text-sm font-medium text-slate-700">What to record</legend>
          {([
            ['void', 'Nothing', 'They left within five school days of the first report card, or were moved to another class of the course.'],
            ['withdrawn', 'A withdrawal', 'They left later than that. The transcript shows a W with the mark they had that day.'],
          ] as const).map(([id, title, note]) => (
            <label key={id} className="flex cursor-pointer items-start gap-3 text-sm">
              <input type="radio" name="leaving" checked={as === id} onChange={() => setAs(id)} className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-cyan-600" />
              <span><span className="block font-medium text-slate-900">{title}</span><span className="block text-slate-500">{note}</span></span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="text-sm text-slate-600">A Grade 9 or 10 course that wasn’t finished isn’t shown on a transcript, so there is nothing to record.</p>
      )}
      {as === 'withdrawn' && shows && (
        <Field label="Mark that day" htmlFor="leaving-mark" required><input id="leaving-mark" inputMode="numeric" value={mark} onChange={(e) => setMark(e.target.value)} className={inputClass} /></Field>
      )}
      <Field label="Note" htmlFor="leaving-note" hint="For the office only."><input id="leaving-note" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={inputClass} /></Field>
    </RecordDialog>
  )
}

/** What the transcript's Note column says beside a course, beyond what the course itself tells it. */
export function NotesDialog({ data, attempt, onClose, onSaved }: DialogProps & { attempt: CourseAttempt }) {
  const [notes, setNotes] = useState<string[]>(attempt.transcriptNotes)
  // Extraordinary circumstances are only ever noted on a Grade 11 or 12 course.
  const choices = Object.entries(data.options.notes).filter(([letter]) => letter !== 'S' || canWithdraw(attempt))
  return (
    <RecordDialog
      title="Transcript note"
      subtitle={nameOf(attempt)}
      onClose={onClose}
      onSaved={onSaved}
      onSave={() => setTranscriptNotes(data.studentId, attempt.attemptId, notes)}
    >
      <fieldset className="space-y-2.5">
        <legend className="mb-1.5 text-sm text-slate-600">Tick what applies. Its letter goes in the Note column.</legend>
        {choices.map(([letter, meaning]) => (
          <label key={letter} className="flex cursor-pointer items-start gap-3 text-sm text-slate-900">
            <input type="checkbox" checked={notes.includes(letter)} onChange={(e) => setNotes((was) => (e.target.checked ? [...was, letter] : was.filter((n) => n !== letter)))} className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-cyan-600" />
            <span>{meaning} <span className="text-slate-500">({letter})</span></span>
          </label>
        ))}
      </fieldset>
      {canWithdraw(attempt) && <p className="text-sm text-slate-500">A parent, or a student who is 18, asks for the extraordinary circumstances note and the principal decides.</p>}
    </RecordDialog>
  )
}

/** Which requirement a course fills, when the principal decides it. */
export function CountsAsDialog({ data, attempt, onClose, onSaved }: DialogProps & { attempt: CourseAttempt }) {
  const [slot, setSlot] = useState(attempt.countsAs ?? '')
  const [substitution, setSubstitution] = useState(attempt.substitution)
  const [reason, setReason] = useState('')
  const { used, allowed } = data.progress.substitutions
  return (
    <RecordDialog
      title={`What ${attempt.code ?? attempt.title} counts toward`}
      subtitle="SchoolMule places each course where it helps most. Choose here only when the principal decides otherwise."
      onClose={onClose}
      onSaved={onSaved}
      onSave={() => setCountsAs(data.studentId, attempt.attemptId, { countsAs: slot || null, substitution: Boolean(slot) && substitution, reason: reason.trim() })}
    >
      <Field label="Requirement" htmlFor="counts-slot">
        <select id="counts-slot" value={slot} onChange={(e) => setSlot(e.target.value)} className={selectClass}>
          <option value="">Let SchoolMule work it out</option>
          {data.options.slots.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </Field>
      {slot && (
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" checked={substitution} onChange={(e) => setSubstitution(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-cyan-600" />
          <span>
            <span className="block font-medium text-slate-900">This is a substitution</span>
            <span className="block text-slate-500">The course replaces a compulsory one it isn’t made for. {used} of {allowed} used. The transcript says so.</span>
          </span>
        </label>
      )}
      <Field label="Why" htmlFor="counts-why"><input id="counts-why" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={inputClass} /></Field>
    </RecordDialog>
  )
}

export function DetailsDialog({ data, onClose, onSaved }: DialogProps) {
  const r = data.record
  const [draft, setDraft] = useState({
    legalLastName: r.legalLastName ?? '', legalFirstNames: r.legalFirstNames ?? '', grade9Year: String(r.grade9Year), enteredOn: r.enteredOn ?? '', leftOn: r.leftOn ?? '',
    hoursRequired: String(r.hoursRequired), diplomaOn: r.diplomaOn ?? '', certificateOn: r.certificateOn ?? '', notes: r.notes ?? '',
  })
  const set = (change: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...change }))
  const field = (key: keyof typeof draft, label: string, props: { type?: string; hint?: string; inputMode?: 'numeric' } = {}) => (
    <Field label={label} htmlFor={`record-${key}`} hint={props.hint}>
      <input id={`record-${key}`} type={props.type ?? 'text'} inputMode={props.inputMode} value={draft[key]} onChange={(e) => set({ [key]: e.target.value })} className={inputClass} />
    </Field>
  )
  return (
    <RecordDialog
      title="Record details"
      subtitle="What an Ontario transcript needs beside the courses."
      size="lg"
      problem={!/^\d{4}$/.test(draft.grade9Year) ? 'Enter the year the student started Grade 9.' : !/^\d{1,2}$/.test(draft.hoursRequired) ? 'Required hours are a whole number from 0 to 40.' : null}
      onClose={onClose}
      onSaved={onSaved}
      onSave={() => saveRecordDetails(data.studentId, {
        ...draft, enteredOn: draft.enteredOn || null, leftOn: draft.leftOn || null, diplomaOn: draft.diplomaOn || null, certificateOn: draft.certificateOn || null,
        grade9Year: Number(draft.grade9Year), hoursRequired: Number(draft.hoursRequired),
      })}
    >
      <FieldRow>{field('legalLastName', 'Legal last name')}{field('legalFirstNames', 'Legal first and middle names')}</FieldRow>
      <FieldRow>{field('grade9Year', 'Year they started Grade 9', { inputMode: 'numeric', hint: 'It decides which diploma rules apply.' })}{field('hoursRequired', 'Community hours required', { inputMode: 'numeric', hint: '40, or fewer for a student who came to Ontario later.' })}</FieldRow>
      <FieldRow>{field('enteredOn', 'Started at your school', { type: 'date' })}{field('leftOn', 'Left your school', { type: 'date' })}</FieldRow>
      <FieldRow>{field('diplomaOn', 'Diploma granted', { type: 'date', hint: 'Once the principal has granted it.' })}{field('certificateOn', 'Certificate granted', { type: 'date' })}</FieldRow>
      <Field label="Notes" htmlFor="record-notes" hint="For the office only."><textarea id="record-notes" rows={2} maxLength={1000} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} className={textareaClass} /></Field>
    </RecordDialog>
  )
}

/** What was corrected on a locked course, and why. */
export function CorrectionsDialog({ attempt, onClose }: { attempt: CourseAttempt; onClose: () => void }) {
  const [list, setList] = useState<RecordCorrection[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    getCorrections(attempt.attemptId).then((found) => { if (live) setList(found) }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [attempt.attemptId])
  return (
    <Modal isOpen onClose={onClose} size="md">
      <ModalHeader title="What was changed" subtitle={nameOf(attempt)} />
      <ModalBody>
        {failed ? <p className="text-sm text-slate-600">They couldn’t be loaded. Close this and try again.</p> : !list ? <div className="flex justify-center py-8"><Spinner size="md" /></div> : (
          <ul className="divide-y divide-line">
            {list.map((c) => (
              <li key={c.changedAt} className="py-2.5 text-sm">
                <p className="font-medium text-slate-900">{correctionWords(c.before, c.after)}</p>
                <p className="text-slate-700">{c.reason}</p>
                <p className="text-slate-500">{[c.changedBy, new Date(c.changedAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })].filter(Boolean).join(', ')}</p>
              </li>
            ))}
          </ul>
        )}
      </ModalBody>
      <ModalFooter><Button type="button" variant="secondary" onClick={onClose}>Close</Button></ModalFooter>
    </Modal>
  )
}
