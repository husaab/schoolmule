import { describe, expect, it } from 'vitest'
import { admissionsQuestions, formLimitsProblem, hasSeats, openWords, parseSeats, seatLines, seatsByOption, seatsSummary, seatWords } from './formSeats'

describe('seats on a question', () => {
  it('reads a whole number, and a blank as no limit', () => {
    expect([parseSeats(' 20 '), parseSeats(''), parseSeats('0'), parseSeats('2.5'), parseSeats('-1'), parseSeats('100001')]).toEqual([20, null, 0, undefined, undefined, undefined])
  })
  it('keeps seats by option, only where there is a number', () => {
    expect(seatsByOption(['JK', 'SK', ''], ['18', '', '5'])).toEqual({ JK: 18 })
    expect(seatsByOption(['JK'], [''])).toBeNull()
  })
  it('sums them up on the card', () => {
    expect(seatsSummary({ JK: 18, SK: 20 })).toBe('38 seats on 2 options')
    expect(seatsSummary({ JK: 1 })).toBe('1 seat on 1 option')
    expect(seatsSummary(null)).toBeNull()
  })
  it('only dropdowns and choices can have them', () => {
    expect(hasSeats({ fieldType: 'select', seats: { JK: 1 } })).toBe(true)
    expect(hasSeats({ fieldType: 'text', seats: { JK: 1 } })).toBe(false)
  })
})

describe('what the office reads', () => {
  const counts = { whenFull: 'waitlist' as const, total: 40, taken: 21, waiting: 3, fieldId: 'g', fieldLabel: 'Grade', options: [{ option: 'JK', seats: 18, taken: 19, waiting: 3 }] }
  it('lists the whole form, then each option, and says when one is over', () => {
    const lines = seatLines(counts)
    expect(lines.map((l) => [l.label, l.full, seatWords(l)])).toEqual([['Whole form', false, '21 of 40 taken, 3 waiting'], ['JK', true, '19 of 18 taken, 3 waiting']])
    expect(seatLines(null)).toEqual([])
    expect(seatLines({ ...counts, total: null })).toHaveLength(1)
  })
  it('says when a form opens and closes', () => {
    expect(openWords({ opensOn: '2027-03-01', closesOn: null }, '2027-02-01')).toMatch(/^Opens .*2027/)
    expect(openWords({ opensOn: '2027-03-01', closesOn: '2027-04-01' }, '2027-03-01')).toMatch(/^Open until/)
    expect(openWords({ opensOn: null, closesOn: '2027-04-01' }, '2027-04-02')).toMatch(/^Last day was/)
    expect(openWords({ opensOn: null, closesOn: null }, '2027-04-02')).toBeNull()
  })
  it('refuses days the wrong way round and a form without a seat', () => {
    expect(formLimitsProblem({ opensOn: '2027-04-01', closesOn: '2027-03-01', seats: '' })).toMatch(/last day/)
    expect(formLimitsProblem({ opensOn: '', closesOn: '', seats: 'many' })).toMatch(/whole number/)
    expect(formLimitsProblem({ opensOn: '', closesOn: '', seats: '0' })).toMatch(/at least one/)
    expect(formLimitsProblem({ opensOn: '2027-03-01', closesOn: '2027-03-01', seats: '20' })).toBeNull()
  })
})

it('the ready admissions form asks about each child, then the family', () => {
  const q = admissionsQuestions(['JK', 'Grade 1'])
  expect(q.filter((f) => f.perChild).map((f) => f.label)).toContain('Grade applying for')
  expect(q.find((f) => f.fieldType === 'select')?.options).toEqual(['JK', 'Grade 1'])
  expect(q.filter((f) => f.fieldType === 'guardians')).toHaveLength(1)
})
