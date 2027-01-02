import { describe, expect, it } from 'vitest'
import { aboutSeats, andList, childTitle, guardiansGiven, guardiansProblem, nameQuestion, optionNote, sectionsOf, slotOf, waitNote, whoWaits } from './familyForm'
import type { FormField, PublicSeats } from '@/services/types/registration'

const field = (fieldId: string, over: Partial<FormField> = {}): FormField => ({
  fieldId, fieldType: 'text', label: fieldId, placeholder: null, isRequired: false, options: null, sortOrder: 0, ...over,
})
const person = { name: 'Sara Haddad', relation: 'Mother', email: 'sara@example.test', phone: '' }

describe('guardians', () => {
  it('leaves out rows nobody typed in, and trims the rest', () => {
    expect(guardiansGiven([{ name: ' Sara Haddad ', relation: 'Mother', email: ' sara@example.test', phone: '' }, { name: '', relation: 'Father', email: '', phone: '' }])).toEqual([person])
  })
  it('asks for what is missing, one thing at a time', () => {
    expect(guardiansProblem([], true)).toBe('Add at least one person')
    expect(guardiansProblem([], false)).toBeNull()
    expect(guardiansProblem([{ ...person, name: '' }], false)).toMatch(/name of everyone/)
    expect(guardiansProblem([{ ...person, relation: '' }], false)).toMatch(/related to your child/)
    expect(guardiansProblem([{ ...person, email: 'sara@' }], false)).toMatch(/email address/)
    expect(guardiansProblem([{ ...person, email: '' }], false)).toMatch(/email or a phone number/)
    expect(guardiansProblem([person], true)).toBeNull()
  })
})

describe('questions for each child', () => {
  const fields = [
    field('intro'), field('childName', { label: 'Child’s full name', perChild: true }), field('address'),
    field('grade', { perChild: true }), field('pay', { fieldType: 'payment', perChild: true }),
  ]
  it('stands the children where their first question is, and numbers as the page reads', () => {
    const s = sectionsOf(fields)
    expect([s.before, s.each, s.after].map((l) => l.map((f) => f.fieldId))).toEqual([['intro'], ['childName', 'grade'], ['address', 'pay']])
    expect(s.numbers).toEqual({ intro: 1, childName: 2, grade: 3, address: 4, pay: 5 })
  })
  it('changes nothing on a form that asks nothing for each child', () => {
    const s = sectionsOf([field('a'), field('b')])
    expect(s.before).toHaveLength(2)
    expect(s.each).toEqual([])
  })
  it('finds the child’s name among the questions for each child, never a parent’s', () => {
    expect(nameQuestion([field('p', { label: 'Parent full name' }), ...fields])?.fieldId).toBe('childName')
    expect(nameQuestion([field('s', { label: 'Name of student' })])?.fieldId).toBe('s')
    expect(nameQuestion([field('x')])).toBeNull()
  })
  it('names a child, and keeps their answers apart', () => {
    expect(childTitle('  Lina Haddad ', 2)).toBe('Lina Haddad')
    expect(childTitle('', 2)).toBe('Child 2')
    expect(slotOf('c1', 'grade')).toBe('c1_grade')
    expect(slotOf(null, 'grade')).toBe('grade')
    expect(andList(['Adam', 'Lina', 'Omar'])).toBe('Adam, Lina and Omar')
  })
})

describe('seats', () => {
  const seats: PublicSeats = { whenFull: 'waitlist', allFull: false, fieldId: 'grade', full: ['Grade 1'] }
  const two = [{ key: 'a', option: 'Grade 1' }, { key: 'b', option: 'Grade 2' }]
  it('has a child wait where their answer is full', () => {
    expect(whoWaits(seats, two, null)).toEqual([true, false])
    expect(whoWaits({ ...seats, allFull: true }, two, null)).toEqual([true, true])
    expect(whoWaits(null, two, null)).toEqual([false, false])
  })
  it('believes the server about these children, until something changes', () => {
    const said = { about: aboutSeats(two), waits: [true, true] }
    expect(whoWaits(seats, two, said)).toEqual([true, true])
    expect(whoWaits(seats, [two[0], { key: 'b', option: 'Grade 3' }], said)).toEqual([true, false])
  })
  it('marks a full answer, and says what happens', () => {
    expect(optionNote(seats, 'grade', 'Grade 1')).toBe('full, waitlist only')
    expect(optionNote({ ...seats, whenFull: 'close' }, 'grade', 'Grade 1')).toBe('full')
    expect(optionNote(seats, 'other', 'Grade 1')).toBeNull()
    expect(waitNote(seats, { name: 'Lina', option: 'Grade 1', paid: true })).toBe('Grade 1 has no places left. Lina will join the waitlist. There is nothing to pay for a child on the waitlist.')
    expect(waitNote(seats, { name: 'Lina', option: 'Grade 2', paid: false })).toBe('Grade 2 has no places left after your other children. Lina will join the waitlist.')
  })
})
