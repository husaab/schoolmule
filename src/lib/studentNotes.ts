// Notes and incidents about students: the words and rules the pages share
// (the app copies this file). Who may do what comes from the server, on each
// record (canChange, canClose, canShare…), never from here.

import { showDay } from '@/lib/calendarDay'
import { timeWords } from '@/lib/absenceReports'
import type { ChildLite } from '@/store/useSelectedChildStore'
import type { FamilySharing, FamilyText, IncidentType, NoteDraft, NoteKind, NotePart, NoteRosterStudent, NotesSetup, NoteStudent, SchoolNote, StudentNote } from '@/services/types/studentNotes'

export const MAX_NOTE_TEXT = 5000
export const MAX_FAMILY_TEXT = 3000
export const MAX_NOTE_PLACE = 120
export const MAX_NOTE_STUDENTS = 30

export const PARTS: readonly { id: NotePart; label: string }[] = [
  { id: 'involved', label: 'Involved' },
  { id: 'affected', label: 'Hurt or affected' },
  { id: 'witness', label: 'Saw it' },
]
export const partLabel = (part: NotePart | null): string => PARTS.find((p) => p.id === part)?.label ?? ''

export const SHARING: readonly { id: FamilySharing; label: string; hint: string }[] = [
  { id: 'off', label: 'Nobody', hint: 'Notes and incidents stay with staff.' },
  { id: 'office', label: 'The office', hint: 'Only people with the Notes and incidents permission.' },
  { id: 'staff', label: 'The office and whoever wrote it', hint: 'A teacher can share what they wrote themselves.' },
]

/** "Bullying", or "Note". */
export const noteTitle = (n: Pick<StudentNote, 'kind' | 'type'>): string => (n.kind === 'note' ? 'Note' : n.type ?? 'Incident')
export const noteDay = (day: string): string => showDay(day, { month: 'short', day: 'numeric', year: 'numeric' })
/** "Jan 2, 2027 at 10:20 a.m., Yard" */
export const whenAndWhere = (n: Pick<StudentNote, 'day' | 'time' | 'place'>): string =>
  [`${noteDay(n.day)}${n.time ? ` at ${timeWords(n.time)}` : ''}`, n.place].filter(Boolean).join(', ')

/** "Lina Sample", "Lina Sample and Omar Khan", "Lina Sample and 3 others" */
export const namesInWords = (names: readonly string[]): string =>
  names.length <= 2 ? names.join(' and ') : `${names[0]} and ${names.length - 1} others`
export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] || name

/** Who can read a record, for the person looking at it. */
export const whoSees = (teachersSee: boolean, several: boolean): string =>
  teachersSee
    ? `Seen by ${several ? 'these students’' : 'the student’s'} teachers, whoever wrote it and the office.`
    : 'Seen only by whoever wrote it and the office.'

const stamp = (at: string): string => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
/** "Shared Jan 2, 2027 by Tess Example. Not read yet." */
export const sharedWords = (f: FamilyText): string =>
  `Shared ${stamp(f.sharedAt)}${f.sharedBy ? ` by ${f.sharedBy}` : ''}${f.changedAt ? `, changed ${stamp(f.changedAt)}` : ''}. ${f.seenAt ? `${f.seenBy ?? 'A parent'} read it ${stamp(f.seenAt)}.` : 'Nobody has pressed Got it yet.'}`
/** What to say once it was shared. */
export const toldWords = (child: string, told: number): string =>
  told > 0
    ? `Shared with ${child}’s family. They get an email in 5 minutes.`
    : `Shared with ${child}’s family. No email address is on file for them, so nobody is emailed.`
export const isShared = (n: Pick<StudentNote, 'students'>): boolean => n.students.some((s) => s.family)

/** The kinds that can be picked: those in use, and the one the record already has. */
export const offeredTypes = (types: readonly IncidentType[], current: string | null): IncidentType[] =>
  types.filter((t) => !t.retired || t.typeId === current)

// ── Writing one ─────────────────────────────────────────────

/** The form: the draft, with the chosen students' names beside their ids. */
export interface NoteForm extends Omit<NoteDraft, 'students'> {
  students: Pick<NoteStudent, 'studentId' | 'name' | 'grade' | 'part'>[]
}

export const newNoteForm = (kind: NoteKind, today: string, students: readonly NoteRosterStudent[] = []): NoteForm => ({
  kind, typeId: null, day: today, time: null, place: null, body: '', actionTaken: null, teachersSee: true,
  students: students.map((s) => withPart(s, kind)),
})
export const formOfNote = (n: StudentNote): NoteForm => ({
  kind: n.kind, typeId: n.typeId, day: n.day, time: n.time, place: n.place, body: n.body, actionTaken: n.actionTaken, teachersSee: n.teachersSee,
  students: n.students.map(({ studentId, name, grade, part }) => ({ studentId, name, grade, part })),
})
export const withPart = (s: NoteRosterStudent, kind: NoteKind): NoteForm['students'][number] => ({ ...s, part: kind === 'incident' ? 'involved' : null })

/** What still stands in the way of saving, or null. */
export function noteProblem(f: NoteForm): string | null {
  if (f.students.length === 0) return f.kind === 'incident' ? 'Add the students it is about.' : 'Pick a student.'
  if (f.kind === 'incident' && !f.typeId) return 'Choose what kind of incident it was.'
  if (!f.day) return 'Pick the day.'
  if (!f.body.trim()) return f.kind === 'incident' ? 'Write what happened.' : 'Write the note.'
  return null
}
export const draftOfForm = ({ students, ...rest }: NoteForm): NoteDraft => ({ ...rest, students: students.map(({ studentId, part }) => ({ studentId, part })) })

/** The students that can still be added, for a search box. */
export const addableStudents = (setup: Pick<NotesSetup, 'students'>, chosen: readonly { studentId: string }[]): NoteRosterStudent[] => {
  const taken = new Set(chosen.map((s) => s.studentId))
  return setup.students.filter((s) => !taken.has(s.studentId))
}

// ── A parent's side ─────────────────────────────────────────

/** What the school wrote about the children on show; everything while all are. */
export const notesForChildren = (notes: readonly SchoolNote[], visible: readonly Pick<ChildLite, 'studentId'>[], all: boolean): SchoolNote[] => {
  if (all) return [...notes]
  const ids = new Set(visible.map((c) => c.studentId))
  return notes.filter((n) => ids.has(n.studentId) || ids.has(n.rowId))
}
/** Under a note whose "Got it" was pressed: by this parent, or by another of the child's. */
export const readWords = (n: Pick<SchoolNote, 'seenByMe'>): string => (n.seenByMe ? 'You let the school know it was read.' : 'Another guardian let the school know it was read.')
export const unreadNotes = (notes: readonly SchoolNote[]): SchoolNote[] => notes.filter((n) => !n.seenAt)
/** "The school wrote to you about Lina", "… about Lina and Adam" */
export const unreadWords = (notes: readonly SchoolNote[]): string =>
  `The school wrote to you about ${namesInWords([...new Set(unreadNotes(notes).map((n) => firstNameOf(n.childName)))])}`
