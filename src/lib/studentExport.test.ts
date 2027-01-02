import { describe, expect, it } from 'vitest'
import { columnGroups, exportAction, exportFileName, pickedColumns, startingColumns, whoIsExported, type ExportColumn } from './studentExport'

const column = (key: string, group: ExportColumn['group'], usual = false): ExportColumn => ({ key, label: key, group, usual })
const COLUMNS = [column('name', 'student', true), column('oen', 'student'), column('motherName', 'family', true), column('medicalNotes', 'private')]

describe('exporting students', () => {
  it('starts with the usual columns, then with last time’s', () => {
    expect([...startingColumns(COLUMNS, null)]).toEqual(['name', 'motherName'])
    expect([...startingColumns(COLUMNS, ['oen', 'name', 'a deleted field'])]).toEqual(['name', 'oen'])
    expect([...startingColumns(COLUMNS, ['a deleted field'])]).toEqual(['name', 'motherName'])
  })

  it('never ticks a private column by itself', () => {
    expect([...startingColumns(COLUMNS, ['name', 'medicalNotes'])]).toEqual(['name'])
    expect([...startingColumns([column('medicalNotes', 'private', true)], null)]).toEqual([])
  })

  it('groups the columns and leaves out a heading with none', () => {
    expect(columnGroups(COLUMNS).map((g) => [g.label, g.columns.length])).toEqual([['Student', 2], ['Family', 1], ['Private', 1]])
  })

  it('sends the columns in the order of the file, however they were ticked', () => {
    expect(pickedColumns(COLUMNS, new Set(['medicalNotes', 'name']))).toEqual(['name', 'medicalNotes'])
  })

  it('says who is in the file', () => {
    expect(whoIsExported(130, 130, false)).toBe('All active students (130)')
    expect(whoIsExported(1, 1, true)).toBe('The archived student')
    expect(whoIsExported(12, 1130, false)).toBe('12 students of 1,130, as your search and grade show them')
    expect(exportAction(1)).toBe('Export 1 student')
    expect(exportAction(12)).toBe('Export 12 students')
  })

  it('names the file', () => {
    expect(exportFileName({ grade: 'SK', archived: false, format: 'xlsx', today: '2027-01-02' })).toBe('students-grade-sk-2027-01-02.xlsx')
    expect(exportFileName({ grade: '', archived: true, format: 'csv', today: '2027-01-02' })).toBe('archived-students-2027-01-02.csv')
  })
})
