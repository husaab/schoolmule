import { describe, expect, it } from 'vitest'
import { droppedLessonsNote, importNotes, keptAccountsFrom, keptAccountsNote } from './applyNotes'

const amina = { id: 't1', name: 'Sr. Amina', was: 'Amina Test' }
const omar = { id: 't2', name: 'Mr. Omar', was: 'Omar Test' }
const lena = { id: 't3', name: 'Ms. Lena', was: 'Lena Test' }

describe('keptAccountsFrom', () => {
  it('reads the list, plain or inside { data }', () => {
    expect(keptAccountsFrom({ keptByAccount: [amina] })).toEqual([amina])
    expect(keptAccountsFrom({ status: 'success', data: { keptByAccount: [amina] } })).toEqual([amina])
  })

  it('is empty when the field is missing or not a list', () => {
    for (const raw of [undefined, null, 'x', {}, { keptByAccount: null }, { keptByAccount: 'no' }, { data: {} }]) {
      expect(keptAccountsFrom(raw)).toEqual([])
    }
  })

  it('drops entries without a name or a previous name', () => {
    expect(keptAccountsFrom({ keptByAccount: [amina, null, 3, { name: 'Sr. X' }, { was: 'Y' }, { name: ' ', was: 'Z' }] })).toEqual([amina])
  })

  it('does not need an id', () => {
    expect(keptAccountsFrom({ keptByAccount: [{ name: 'Sr. Amina', was: 'Amina Test' }] })).toEqual([{ id: '', name: 'Sr. Amina', was: 'Amina Test' }])
  })
})

describe('keptAccountsNote', () => {
  it('says nothing for an empty or missing list', () => {
    expect(keptAccountsNote([])).toBeNull()
    expect(keptAccountsNote(undefined)).toBeNull()
  })

  it('names one account', () => {
    expect(keptAccountsNote([amina])).toBe('Kept the staff account of Amina Test for Sr. Amina.')
  })

  it('names two with "and"', () => {
    expect(keptAccountsNote([amina, omar])).toBe('Kept the staff accounts of Amina Test for Sr. Amina and Omar Test for Mr. Omar.')
  })

  it('names three with commas and a last "and"', () => {
    expect(keptAccountsNote([amina, omar, lena])).toBe(
      'Kept the staff accounts of Amina Test for Sr. Amina, Omar Test for Mr. Omar and Lena Test for Ms. Lena.',
    )
  })

  it('has no em dash', () => {
    expect(keptAccountsNote([amina, omar])).not.toContain('\u2014')
  })
})

describe('droppedLessonsNote', () => {
  it('says nothing for none, missing or bad numbers', () => {
    for (const n of [0, -2, undefined, null, NaN, 'x']) expect(droppedLessonsNote(n)).toBeNull()
  })

  it('uses the singular for one', () => {
    expect(droppedLessonsNote(1)).toBe("1 lesson couldn't be brought in, so check the drafts.")
  })

  it('uses the plural for more', () => {
    expect(droppedLessonsNote(4)).toBe("4 lessons couldn't be brought in, so check the drafts.")
  })

  it('reads a number sent as text', () => {
    expect(droppedLessonsNote('2')).toBe("2 lessons couldn't be brought in, so check the drafts.")
  })
})

describe('importNotes', () => {
  it('lists dropped lessons first, then kept accounts', () => {
    expect(importNotes({ droppedLessons: 2, keptByAccount: [amina] })).toEqual([
      "2 lessons couldn't be brought in, so check the drafts.",
      'Kept the staff account of Amina Test for Sr. Amina.',
    ])
  })

  it('is empty when there is nothing to say', () => {
    expect(importNotes({ droppedLessons: 0, keptByAccount: [] })).toEqual([])
    expect(importNotes({})).toEqual([])
  })
})
