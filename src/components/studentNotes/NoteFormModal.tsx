'use client'

// Writes a note about a student or reports an incident, or changes one. What
// a family reads is written apart (FamilyShare), never here.

import { useId, useState } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import Modal from '@/components/shared/modal'
import { Button, Field, FieldRow, ModalBody, ModalFooter, ModalHeader, inputClass, selectClass, textareaClass } from '@/components/shared/modalKit'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { getGradeLabel, type GradeValue } from '@/lib/schoolUtils'
import {
  MAX_NOTE_PLACE, MAX_NOTE_STUDENTS, MAX_NOTE_TEXT, PARTS, addableStudents, draftOfForm, formOfNote, newNoteForm, noteProblem, offeredTypes, withPart, type NoteForm,
} from '@/lib/studentNotes'
import { createNote, updateNote } from '@/services/studentNotesService'
import type { NoteKind, NotePart, NoteRosterStudent, NotesSetup, StudentNote } from '@/services/types/studentNotes'
import { useNotificationStore } from '@/store/useNotificationStore'

/** What the form opens on: one to change, or a new one, with the student when they are known. */
export type NoteStart = { note: StudentNote } | { kind: NoteKind; student?: NoteRosterStudent }

interface NoteFormModalProps {
  start: NoteStart | null
  setup: NotesSetup
  onClose: () => void
  /** `share`: they want to write to the family next. */
  onSaved: (note: StudentNote, share: boolean) => void
}

/** Asked before typed words are thrown away, here and in NoteModal. */
export const leaveQuestion = (onConfirm: () => void): ConfirmRequest => ({ title: 'Leave without saving?', message: 'What you wrote here will be lost.', confirmLabel: 'Leave', tone: 'warning', onConfirm })

const titleOf = (start: NoteStart): string =>
  'note' in start ? (start.note.kind === 'incident' ? 'Change incident' : 'Change note') : start.kind === 'incident' ? 'Report an incident' : 'Write a note'
const withGrade = (s: { name: string; grade: string | null }) => (s.grade === null ? s.name : `${s.name} · Grade ${getGradeLabel(s.grade as GradeValue)}`)

function Form({ start, setup, onClose, onSaved, onTyped }: NoteFormModalProps & { start: NoteStart; onTyped: () => void }) {
  const id = useId()
  const notify = useNotificationStore((s) => s.showNotification)
  const was = 'note' in start ? start.note : null
  const [form, setForm] = useState<NoteForm>(() =>
    'note' in start ? formOfNote(start.note) : newNoteForm(start.kind, setup.today, start.student ? [start.student] : []))
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState<'save' | 'share' | null>(null)
  const incident = form.kind === 'incident'
  const change = (patch: Partial<NoteForm>) => {
    setForm((f) => ({ ...f, ...patch }))
    setProblem(null)
    onTyped()
  }
  const addable = addableStudents(setup, form.students)

  const save = async (share: boolean) => {
    const wrong = noteProblem(form)
    if (wrong) return setProblem(wrong)
    setSaving(share ? 'share' : 'save')
    setProblem(null)
    try {
      const saved = was ? await updateNote(was, draftOfForm(form)) : await createNote(draftOfForm(form))
      notify(was ? 'Saved.' : incident ? 'The incident was reported.' : 'The note was saved.', 'success')
      onSaved(saved, share)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'That didn’t work. Please try again.')
      setSaving(null)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void save(false)
      }}
    >
      <ModalHeader title={titleOf(start)} subtitle="For staff. Families never see what you write here." />
      <ModalBody>
        <Field label={incident ? 'Students' : 'About'}>
          {form.students.length > 0 && (
            <ul className="mb-2 border-t border-line" aria-label="Students it is about">
              {form.students.map((s) => (
                <li key={s.studentId} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-1.5 text-sm">
                  <span className="min-w-0 flex-1 break-words font-medium text-slate-900">{withGrade(s)}</span>
                  {incident && (
                    <select
                      aria-label={`${s.name}'s part in it`}
                      value={s.part ?? 'involved'}
                      onChange={(e) => change({ students: form.students.map((x) => (x.studentId === s.studentId ? { ...x, part: e.target.value as NotePart } : x)) })}
                      className="h-10 cursor-pointer rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-accent lg:h-9"
                    >
                      {PARTS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${s.name}`}
                    onClick={() => change({ students: form.students.filter((x) => x.studentId !== s.studentId) })}
                    className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-fill hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:h-9 lg:w-9"
                  >
                    <XMarkIcon className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {form.students.length < MAX_NOTE_STUDENTS && (
            <SearchableSelect
              value=""
              options={addable.map((s) => ({ value: s.studentId, label: withGrade(s) }))}
              onChange={(picked) => {
                const student = addable.find((s) => s.studentId === picked)
                if (student) change({ students: [...form.students, withPart(student, form.kind)] })
              }}
              placeholder={form.students.length === 0 ? 'Pick a student…' : 'Add another student…'}
              searchPlaceholder="Search by name…"
              ariaLabel={form.students.length === 0 ? 'Pick a student' : 'Add another student'}
            />
          )}
        </Field>

        {incident && (
          <Field label="Kind of incident" htmlFor={`${id}-type`}>
            <select id={`${id}-type`} value={form.typeId ?? ''} onChange={(e) => change({ typeId: e.target.value || null })} className={selectClass}>
              <option value="">Choose…</option>
              {offeredTypes(setup.types, was?.typeId ?? null).map((t) => <option key={t.typeId} value={t.typeId}>{t.label}</option>)}
            </select>
          </Field>
        )}
        <FieldRow>
          <Field label="Day" htmlFor={`${id}-day`}>
            <input id={`${id}-day`} type="date" value={form.day} max={setup.today} onChange={(e) => change({ day: e.target.value })} className={inputClass} />
          </Field>
          {incident && (
            <Field label="Time (optional)" htmlFor={`${id}-time`}>
              <input id={`${id}-time`} type="time" value={form.time ?? ''} onChange={(e) => change({ time: e.target.value || null })} className={inputClass} />
            </Field>
          )}
        </FieldRow>
        {incident && (
          <Field label="Place (optional)" htmlFor={`${id}-place`}>
            <input id={`${id}-place`} type="text" autoComplete="off" maxLength={MAX_NOTE_PLACE} placeholder="e.g. Yard" value={form.place ?? ''} onChange={(e) => change({ place: e.target.value })} className={inputClass} />
          </Field>
        )}
        <Field label={incident ? 'What happened' : 'Note'} htmlFor={`${id}-body`}>
          <textarea id={`${id}-body`} rows={incident ? 5 : 6} maxLength={MAX_NOTE_TEXT} value={form.body} onChange={(e) => change({ body: e.target.value })} className={textareaClass} />
        </Field>
        {incident && (
          <Field label="What was done (optional)" htmlFor={`${id}-action`}>
            <textarea id={`${id}-action`} rows={3} maxLength={MAX_NOTE_TEXT} value={form.actionTaken ?? ''} onChange={(e) => change({ actionTaken: e.target.value })} className={textareaClass} />
          </Field>
        )}
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" checked={form.teachersSee} onChange={(e) => change({ teachersSee: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-accent" />
          <span>
            <span className="block font-medium text-slate-900">The student&apos;s teachers can see this</span>
            <span className="block text-slate-600">
              {form.teachersSee ? 'Whoever teaches them this year, besides you and the office.' : 'Only you and the office can see it.'}
            </span>
          </span>
        </label>
        {incident && !was && setup.tellOffice && <p className="text-sm text-slate-600">The office gets an email that an incident was reported, without names.</p>}
      </ModalBody>
      {/* Stays above the buttons: the form is longer than most screens. */}
      {problem && <p role="alert" className="sticky bottom-16 z-10 border-t border-rose-100 bg-rose-50 px-6 pb-5 pt-3 text-sm text-rose-900">{problem}</p>}
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        {!was && setup.canShare && (
          <Button type="button" variant="secondary" loading={saving === 'share'} disabled={saving !== null} onClick={() => void save(true)}>Save and write to family</Button>
        )}
        <Button type="submit" loading={saving === 'save'} disabled={saving !== null}>{was || !incident ? 'Save' : 'Report'}</Button>
      </ModalFooter>
    </form>
  )
}

export default function NoteFormModal(props: NoteFormModalProps) {
  const { start, onClose, onSaved } = props
  const [typed, setTyped] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const done = () => {
    setTyped(false)
    onClose()
  }
  // A long report is not lost to a press beside the window.
  const leave = () => {
    if (!typed) return done()
    setConfirm(leaveQuestion(done))
  }
  return (
    <>
      <Modal isOpen={start !== null} onClose={leave} size="lg" closeOnEscape ariaLabel={start ? titleOf(start) : undefined}>
        {start && (
          <Form
            {...props}
            start={start}
            onClose={leave}
            onTyped={() => setTyped(true)}
            onSaved={(note, share) => {
              setTyped(false)
              onSaved(note, share)
            }}
          />
        )}
      </Modal>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}
