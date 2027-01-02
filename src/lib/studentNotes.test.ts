import { describe, expect, it } from 'vitest'
import {
  addableStudents, draftOfForm, formOfNote, isShared, namesInWords, newNoteForm, noteProblem, notesForChildren, noteTitle, offeredTypes, readWords, sharedWords, toldWords, unreadNotes, unreadWords, whenAndWhere, whoSees,
} from './studentNotes'
import type { SchoolNote, StudentNote } from '@/services/types/studentNotes'

const lina = { studentId: 's1', name: 'Lina Sample', grade: '4' }
const omar = { studentId: 's2', name: 'Omar Khan', grade: '5' }
const incident: StudentNote = {
  noteId: 'n1', kind: 'incident', typeId: 't1', type: 'Bullying', day: '2027-01-02', time: '10:20', place: 'Yard', body: 'Words.', actionTaken: null,
  status: 'open', closedAt: null, closedBy: null, teachersSee: true, author: { userId: 'u1', name: 'Tess Example' }, createdAt: '2027-01-02T15:30:00Z', updatedAt: '2027-01-02T15:30:00Z',
  students: [{ ...lina, part: 'affected', family: null }, { ...omar, part: 'involved', family: null }], canChange: true, canClose: false, canShare: true, canUnshare: true,
}

describe('the words', () => {
  it('names a record, when and where it was, and who was in it', () => {
    expect(noteTitle(incident)).toBe('Bullying')
    expect(noteTitle({ kind: 'note', type: null })).toBe('Note')
    expect(whenAndWhere(incident)).toBe('Jan 2, 2027 at 10:20 a.m., Yard')
    expect(whenAndWhere({ day: '2027-01-02', time: null, place: null })).toBe('Jan 2, 2027')
    expect(namesInWords(['Lina'])).toBe('Lina')
    expect(namesInWords(['Lina', 'Omar'])).toBe('Lina and Omar')
    expect(namesInWords(['Lina', 'Omar', 'Adam'])).toBe('Lina and 2 others')
  })

  it('says who can read it', () => {
    expect(whoSees(true, false)).toBe('Seen by the student’s teachers, whoever wrote it and the office.')
    expect(whoSees(true, true)).toMatch(/these students’ teachers/)
    expect(whoSees(false, true)).toBe('Seen only by whoever wrote it and the office.')
  })

  it('says what became of words that were shared', () => {
    const family = { text: 'Hi', sharedAt: '2027-01-02T15:00:00Z', sharedBy: 'Tess Example', changedAt: null, seenAt: null, seenBy: null }
    expect(sharedWords(family)).toBe('Shared Jan 2, 2027 by Tess Example. Nobody has pressed Got it yet.')
    expect(sharedWords({ ...family, changedAt: '2027-01-03T15:00:00Z', seenAt: '2027-01-04T15:00:00Z', seenBy: 'Mona Sample' })).toBe('Shared Jan 2, 2027 by Tess Example, changed Jan 3, 2027. Mona Sample read it Jan 4, 2027.')
    expect(toldWords('Lina', 2)).toMatch(/email in 5 minutes/)
    expect(toldWords('Lina', 0)).toMatch(/nobody is emailed/)
    expect(isShared(incident)).toBe(false)
    expect(isShared({ students: [{ ...lina, part: null, family }] })).toBe(true)
  })
})

describe('writing one', () => {
  it('starts on today with the student it is about', () => {
    expect(newNoteForm('note', '2027-01-02', [lina])).toMatchObject({ kind: 'note', day: '2027-01-02', teachersSee: true, students: [{ ...lina, part: null }] })
    expect(newNoteForm('incident', '2027-01-02', [lina]).students[0].part).toBe('involved')
  })

  it('says what is missing, one thing at a time', () => {
    const form = newNoteForm('incident', '2027-01-02')
    expect(noteProblem(form)).toMatch(/Add the students/)
    expect(noteProblem({ ...form, students: [{ ...lina, part: 'involved' }] })).toMatch(/what kind/)
    expect(noteProblem({ ...form, students: [{ ...lina, part: 'involved' }], typeId: 't1', body: '  ' })).toBe('Write what happened.')
    expect(noteProblem({ ...formOfNote(incident), day: '' })).toBe('Pick the day.')
    expect(noteProblem(formOfNote(incident))).toBeNull()
  })

  it('sends ids and parts, never names', () => {
    expect(draftOfForm(formOfNote(incident)).students).toEqual([{ studentId: 's1', part: 'affected' }, { studentId: 's2', part: 'involved' }])
  })

  it('offers the kinds in use, a retired one only where it is', () => {
    const types = [{ typeId: 't1', label: 'Bullying', retired: true, inUse: true }, { typeId: 't2', label: 'Injury', retired: false, inUse: false }]
    expect(offeredTypes(types, null).map((t) => t.typeId)).toEqual(['t2'])
    expect(offeredTypes(types, 't1').map((t) => t.typeId)).toEqual(['t1', 't2'])
    expect(addableStudents({ students: [lina, omar] }, [lina])).toEqual([omar])
  })
})

describe('a parent’s side', () => {
  const note = (over: Partial<SchoolNote>): SchoolNote => ({ noteId: 'n1', rowId: 's1', studentId: 's1', childName: 'Lina Sample', day: '2027-01-02', text: 'Hi', from: null, sharedAt: '2027-01-02T15:00:00Z', changedAt: null, seenAt: null, seenByMe: false, ...over })

  it('shows one child’s notes, an older year’s included, or everybody’s', () => {
    const notes = [note({}), note({ noteId: 'n2', rowId: 'old', studentId: 's1' }), note({ noteId: 'n3', rowId: 's9', studentId: 's9' })]
    expect(notesForChildren(notes, [{ studentId: 's1' }], false).map((n) => n.noteId)).toEqual(['n1', 'n2'])
    expect(notesForChildren(notes, [{ studentId: 'old' }], false).map((n) => n.noteId)).toEqual(['n2'])
    expect(notesForChildren(notes, [], true)).toHaveLength(3)
  })

  it('says who let the school know', () => {
    expect(readWords({ seenByMe: true })).toMatch(/^You let/)
    expect(readWords({ seenByMe: false })).toMatch(/^Another guardian/)
  })

  it('names the children there is something new about, once each', () => {
    const notes = [note({}), note({ noteId: 'n2' }), note({ noteId: 'n3', childName: 'Adam Sample' }), note({ noteId: 'n4', childName: 'Sara Sample', seenAt: '2027-01-02T16:00:00Z' })]
    expect(unreadNotes(notes)).toHaveLength(3)
    expect(unreadWords(notes)).toBe('The school wrote to you about Lina and Adam')
  })
})
