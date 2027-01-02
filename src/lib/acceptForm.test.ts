import { describe, expect, it } from 'vitest'
import { acceptBlocker, acceptDone, acceptLabel, choiceOf, choicesFor, classesLine, deleteWarning, familyLine, isForNewStudents, readChoice } from './acceptForm'
import type { AcceptResult, AcceptRow } from '@/services/types/registrationAccept'
import type { FormField } from '@/services/types/registration'

const row = (over: Partial<AcceptRow> = {}): AcceptRow => ({
  submissionId: 's1', name: 'Lina Haddad', grade: '2', status: 'new', action: 'create', reason: 'New student', matches: [], student: null,
  lines: [], fills: [], guardians: [], returning: null, classes: 6, hasHomeroom: true, ...over,
})
const adam = { studentId: 'st1', name: 'Adam Haddad', grade: '4' }
const f = (over: Partial<FormField>): FormField => ({ fieldId: 'f', fieldType: 'text', label: 'Question', placeholder: null, isRequired: false, options: null, sortOrder: 0, ...over })

describe('choices', () => {
  it('offers a new student, the status alone, or nothing', () => {
    expect(choicesFor(row()).map((c) => c.value)).toEqual(['create', 'mark', 'skip'])
    expect(choiceOf(row())).toBe('create')
  })
  it('names every student the child may be, once', () => {
    const ask = row({ action: 'ask', matches: [adam, { ...adam, studentId: 'st2', name: 'Adam Hadad' }] })
    expect(choicesFor(ask).map((c) => c.label)).toEqual(['Same child as Adam Haddad, Grade 4', 'Same child as Adam Hadad, Grade 4', 'Add as a new student', 'Mark accepted, add nobody', 'Leave out'])
    expect(choiceOf(ask)).toBe('')
    expect(choicesFor(row({ action: 'update', student: adam, matches: [adam] })).filter((c) => c.value.startsWith('update'))).toHaveLength(1)
  })
  it('never offers to add somebody the school can’t have, or somebody who was added already', () => {
    expect(choicesFor(row({ action: 'error' })).map((c) => c.value)).toEqual(['mark', 'skip'])
    expect(choicesFor(row({ action: 'mark', student: adam })).map((c) => c.value)).toEqual(['mark', 'skip'])
  })
  it('reads a choice back', () => {
    expect(readChoice('update:st1')).toEqual({ decision: 'update', studentId: 'st1' })
    expect(readChoice('skip')).toEqual({ decision: 'skip', studentId: null })
  })
})

describe('the button', () => {
  it('says who, and waits until everything is chosen', () => {
    expect(acceptLabel([row()])).toBe('Accept Lina Haddad')
    expect(acceptLabel([row(), row({ action: 'mark' }), row({ action: 'skip' })])).toBe('Accept 2 children')
    expect(acceptBlocker([row(), row({ action: 'ask', name: 'Adam' })])).toBe('Choose what to do with Adam.')
    expect(acceptBlocker([row({ action: 'ask' }), row({ action: 'ask' })])).toBe('Choose what to do with 2 children.')
    expect(acceptBlocker([row({ action: 'skip' })])).toBe('Nobody here would be accepted.')
    expect(acceptBlocker([row()])).toBeNull()
  })
  it('says which classes', () => {
    expect(classesLine(row())).toBe('Joins 6 classes of Grade 2')
    expect(classesLine(row({ classes: 0, grade: 'JK' }))).toBe('JK has no classes yet')
    expect(classesLine(row({ grade: null }))).toBe('No grade, so no classes')
    expect(classesLine(row({ action: 'update', student: adam, classes: 0, hasClasses: true }))).toBe('Keeps the classes they are in')
  })
})

describe('afterwards', () => {
  const result = (action: AcceptResult['action'], name = 'Lina Haddad'): AcceptResult => ({ submissionId: name + action, name, action, reason: '', studentId: null })
  it('says what was done', () => {
    expect(acceptDone([result('create')], 6)).toEqual({ text: 'Lina Haddad is accepted, and a student now. They are in their grade’s classes.', bad: false })
    expect(acceptDone([result('update')], 0).text).toBe('Lina Haddad is accepted. They were a student already.')
    expect(acceptDone([result('mark')], 0).text).toBe('Lina Haddad is accepted.')
    expect(acceptDone([result('create'), result('update'), result('mark'), result('skip')], 0).text).toBe('3 children accepted. 1 added as a new student, 1 was a student already and 1 only marked accepted. 1 child left as it was.')
  })
  it('is bad news when somebody couldn’t be saved', () => {
    expect(acceptDone([result('error')], 0)).toEqual({ text: 'Nobody was accepted. 1 child couldn’t be saved.', bad: true })
  })
})

describe('a family’s responses', () => {
  const family = { position: 1, paidWith: null, others: [{ submissionId: 's2', name: 'Adam Haddad', status: 'new' }, { submissionId: 's3', name: 'Omar Haddad', status: 'new' }] }
  it('names the others', () => {
    expect(familyLine(family)).toBe('Sent with Adam Haddad and Omar Haddad')
    expect(familyLine(null)).toBeNull()
  })
  it('says what goes, and who stays', () => {
    expect(deleteWarning({ importedAs: 'Lina Haddad', family: null, all: false })).toBe('These answers, with any files and signature, are deleted for good. Lina Haddad stays a student.')
    expect(deleteWarning({ importedAs: null, family, all: true })).toMatch(/^All 3 children’s answers/)
  })
})

it('knows a form for new students from a trip form', () => {
  expect(isForNewStudents([f({ label: 'Student name' }), f({ label: 'Grade', fieldType: 'select' })])).toBe(false)
  expect(isForNewStudents([f({ label: 'Date of Birth', fieldType: 'date' })])).toBe(true)
  expect(isForNewStudents([f({ perChild: true })])).toBe(true)
  expect(isForNewStudents([f({ fieldType: 'guardians' })])).toBe(true)
  expect(isForNewStudents([f({ fieldType: 'select', seats: { JK: 3 } })])).toBe(true)
})
