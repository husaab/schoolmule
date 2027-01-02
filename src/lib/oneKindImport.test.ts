// One file of one kind, whatever else is in it.
import { describe, expect, it, vi } from 'vitest'
import type { ImportBatch, ImportColumn, ImportSheet, SheetPatch } from '@/services/types/listImport'
import { columnExamples, holdsMore, leftOutSheets, matchedLine, oneFile, onlyKind, readList } from './oneKindImport'

const column = (index: number, mappedTo: string | null, over: Partial<ImportColumn> = {}): ImportColumn => ({
  index, heading: `Column ${index}`, type: 'text', filled: 20, distinct: 20, mappedTo, confidence: mappedTo ? 0.95 : null, ...over,
})
const sheet = (sheetId: string, kind: ImportSheet['kind'], over: Partial<ImportSheet> = {}): ImportSheet => ({
  sheetId, fileName: 'School.xlsx', sheetName: sheetId, kind, kindSource: 'ai', rowCount: 20,
  columns: [column(0, 'name'), column(1, 'grade')], valueMaps: {}, sampleRows: [], fields: [], ...over,
})
const batch = (sheets: ImportSheet[]): ImportBatch => ({ batchId: 'b1', status: 'draft', createdAt: '2027-01-02T00:00:00Z', appliedAt: null, undoneAt: null, summary: {}, sheets })

describe('which sheets come in', () => {
  it('a list of students stays as it is', () => {
    expect(onlyKind([sheet('a', 'students')], 'students')).toEqual({ changes: [], sure: true })
  })

  it('leaves out the staff and the classes of a whole-school workbook', () => {
    expect(onlyKind([sheet('a', 'staff'), sheet('b', 'students'), sheet('c', 'classes'), sheet('d', 'students'), sheet('e', 'unknown')], 'students')).toEqual({
      changes: [{ sheetId: 'a', kind: 'skip' }, { sheetId: 'c', kind: 'skip' }, { sheetId: 'e', kind: 'skip' }], sure: true,
    })
  })

  it('takes the file at the person’s word when nothing in it reads like students, and says it isn’t sure', () => {
    expect(onlyKind([sheet('a', 'unknown')], 'students')).toEqual({ changes: [{ sheetId: 'a', kind: 'students' }], sure: false })
    expect(onlyKind([sheet('a', 'staff')], 'students')).toEqual({ changes: [{ sheetId: 'a', kind: 'students' }], sure: false })
  })

  it('then a sheet nobody could place is likelier than one that reads like staff', () => {
    expect(onlyKind([sheet('a', 'staff'), sheet('b', 'unknown')], 'students')).toEqual({
      changes: [{ sheetId: 'a', kind: 'skip' }, { sheetId: 'b', kind: 'students' }], sure: false,
    })
  })

  it('does the same for the other kinds', () => {
    expect(onlyKind([sheet('a', 'students'), sheet('b', 'parents')], 'parents')).toEqual({ changes: [{ sheetId: 'a', kind: 'skip' }], sure: true })
    expect(onlyKind([sheet('a', 'unknown')], 'staff')).toEqual({ changes: [{ sheetId: 'a', kind: 'staff' }], sure: false })
  })

  it('a file with nothing in it has nothing to change', () => {
    expect(onlyKind([], 'students')).toEqual({ changes: [], sure: false })
  })

  it('names the sheets that were left out', () => {
    expect(leftOutSheets([sheet('Kids', 'students'), sheet('Staff', 'skip'), sheet('Classes', 'skip')])).toBe('“Staff” and “Classes” in this file aren’t brought in.')
    expect(leftOutSheets([sheet('Kids', 'students'), sheet('Staff', 'skip')])).toBe('“Staff” in this file isn’t brought in.')
    expect(leftOutSheets([sheet('Kids', 'students')])).toBeNull()
  })
})

describe('reading the file', () => {
  const file = { name: 'kids.csv' } as File
  const tools = (read: ImportBatch) => {
    let now = read
    return {
      createBatch: vi.fn(async () => now),
      updateSheet: vi.fn(async (_batch: string, sheetId: string, patch: SheetPatch) => {
        now = batch(now.sheets.map((s) => (s.sheetId === sheetId ? { ...s, ...(patch.kind && { kind: patch.kind }) } : s)))
        return now
      }),
      deleteBatch: vi.fn(async () => undefined),
    }
  }

  it('a student list is one call', async () => {
    const t = tools(batch([sheet('a', 'students')]))
    const { batch: got, sure } = await readList(file, 'students', t)
    expect(got.sheets.map((s) => s.kind)).toEqual(['students'])
    expect(sure).toBe(true)
    expect(t.createBatch).toHaveBeenCalledWith([file], 'students')
    expect(t.updateSheet).not.toHaveBeenCalled()
  })

  it('makes the sheets students or nothing, and answers what the server says last', async () => {
    const t = tools(batch([sheet('a', 'staff'), sheet('b', 'unknown')]))
    const { batch: got, sure } = await readList(file, 'students', t)
    expect(got.sheets.map((s) => s.kind)).toEqual(['skip', 'students'])
    expect(sure).toBe(false)
    expect(t.deleteBatch).not.toHaveBeenCalled()
  })

  it('leaves no unfinished import behind when that fails', async () => {
    const t = tools(batch([sheet('a', 'unknown')]))
    t.updateSheet.mockRejectedValue(new Error('offline'))
    await expect(readList(file, 'students', t)).rejects.toThrow('offline')
    expect(t.deleteBatch).toHaveBeenCalledWith('b1')
  })

  it('still says what went wrong when the import can’t be removed either', async () => {
    const t = tools(batch([sheet('a', 'unknown')]))
    t.updateSheet.mockRejectedValue(new Error('offline'))
    t.deleteBatch.mockRejectedValue(new Error('still offline'))
    await expect(readList(file, 'students', t)).rejects.toThrow('offline')
  })

  it('takes one file', () => {
    expect(oneFile([file])).toBeNull()
    expect(oneFile([file, file])).toBe('Import one file at a time.')
  })
})

describe('what was matched', () => {
  it('counts the columns that have something in them', () => {
    expect(matchedLine([sheet('a', 'students', { columns: [column(0, 'name'), column(1, 'grade'), column(2, null), column(3, null, { filled: 0 })] })], 'students'))
      .toBe('We matched 2 of 3 columns. Change any that aren’t right.')
  })

  it('says so when it is none of them', () => {
    expect(matchedLine([sheet('a', 'students', { columns: [column(0, null), column(1, null)] })], 'students')).toBe('We couldn’t match your columns. Choose what each one holds.')
  })

  it('asks for a sheet when every one is left out', () => {
    expect(matchedLine([sheet('a', 'skip'), sheet('b', 'skip')], 'students')).toBe('Choose which sheet holds your students.')
  })

  it('leaves out the sheets that don’t come in', () => {
    expect(matchedLine([sheet('a', 'skip'), sheet('b', 'students', { columns: [column(0, 'name'), column(1, null)] })], 'students')).toBe('We matched 1 of 2 columns. Change any that aren’t right.')
  })
})

describe('an import that was changed in another window', () => {
  const none = { create: 0, already: 0, problems: 0 }
  const counts = (over: object) => ({ counts: { students: { ...none, create: 3 }, staff: none, parents: none, classes: none, ...over } })

  it('holds more than students once it would make staff or classes', () => {
    expect(holdsMore(counts({}), 'students')).toBe(false)
    expect(holdsMore(counts({ staff: { ...none, already: 2 } }), 'students')).toBe(false)
    expect(holdsMore(counts({ staff: { ...none, create: 1 } }), 'students')).toBe(true)
    expect(holdsMore(counts({ classes: { ...none, create: 1 } }), 'students')).toBe(true)
    expect(holdsMore(counts({ parents: { ...none, linked: 1 } }), 'students')).toBe(true)
    expect(holdsMore(counts({}), 'parents')).toBe(true)
  })
})

describe('what a column holds, by example', () => {
  const rows = [['Amina Test', '4', ''], ['Amina Test', '5', ''], ['Omar Test', '5', ''], ['Lina Test', '6', '']]

  it('shows its first different values', () => {
    const s = sheet('a', 'students', { sampleRows: rows })
    expect(columnExamples(s, column(0, 'name'))).toEqual(['Amina Test', 'Omar Test'])
    expect(columnExamples(s, column(1, 'grade'))).toEqual(['4', '5'])
  })

  it('has none for a column that is empty in the first rows', () => {
    expect(columnExamples(sheet('a', 'students', { sampleRows: rows }), column(2, null))).toEqual([])
    expect(columnExamples(sheet('a', 'students', { sampleRows: [[null, ' ']] }), column(0, null))).toEqual([])
  })
})
