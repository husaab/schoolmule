// src/lib/studentListImport.ts
// Students → Import students: the list import (lib/listImport) for one file
// that holds students. Pure but for `readStudentList`, which takes its calls.

import type { ImportBatch, ImportCheck, ImportColumn, ImportSheet, SheetKind, SheetPatch } from '@/services/types/listImport'

/** The page with the dialog open, for a link from elsewhere (Muley, the app). */
export const IMPORT_STUDENTS_PARAM = 'import'

/**
 * What has to change so that only students come in. The person said this file
 * holds students, so when no sheet reads like it one of them is taken at their
 * word, and `sure` is false: its columns need a look.
 */
export function studentsOnly(sheets: readonly Pick<ImportSheet, 'sheetId' | 'kind'>[]): { changes: { sheetId: string; kind: 'students' | 'skip' }[]; sure: boolean } {
  const sure = sheets.some((s) => s.kind === 'students')
  const guess = sure ? undefined : sheets.find((s) => s.kind === 'unknown') ?? sheets[0]
  const changes = sheets.flatMap((s) => {
    const kind = s.kind === 'students' || s === guess ? 'students' as const : 'skip' as const
    return s.kind === kind ? [] : [{ sheetId: s.sheetId, kind }]
  })
  return { changes, sure }
}

interface Calls {
  createBatch: (files: File[]) => Promise<ImportBatch>
  updateSheet: (batchId: string, sheetId: string, patch: SheetPatch) => Promise<ImportBatch>
  deleteBatch: (batchId: string) => Promise<unknown>
}

/** Reads the file and leaves only students in it. Nothing is left behind when that can't be done. */
export async function readStudentList(file: File, { createBatch, updateSheet, deleteBatch }: Calls): Promise<{ batch: ImportBatch; sure: boolean }> {
  let batch = await createBatch([file])
  const { changes, sure } = studentsOnly(batch.sheets)
  try {
    for (const { sheetId, kind } of changes) batch = await updateSheet(batch.batchId, sheetId, { kind })
  } catch (err) {
    await deleteBatch(batch.batchId).catch(() => {})
    throw err
  }
  return { batch, sure }
}

/** Why these can't be read, before anything is sent. */
export const oneFile = (files: readonly unknown[]): string | null => (files.length > 1 ? 'Import one file at a time.' : null)

/** Of a file with several sheets, which ones come in. */
export const STUDENTS_OR_NOT: readonly { id: SheetKind; label: string }[] = [
  { id: 'students', label: 'Students' },
  { id: 'skip', label: 'Leave out' },
]

/** The dialog shows only students. Staff or classes can be in the import when somebody put them there in another window: nobody would see them come in here. */
export const holdsMore = ({ counts }: Pick<ImportCheck, 'counts'>): boolean => counts.staff.create + counts.classes.create > 0

/** "“Staff” and “Classes” in this file aren’t brought in.", or null. */
export function leftOutSheets(sheets: readonly Pick<ImportSheet, 'kind' | 'sheetName' | 'fileName'>[]): string | null {
  const names = sheets.filter((s) => s.kind === 'skip').map((s) => `“${s.sheetName ?? s.fileName}”`)
  if (!names.length) return null
  const last = names.pop()
  return `${names.length ? `${names.join(', ')} and ` : ''}${last} in this file ${names.length ? 'aren’t' : 'isn’t'} brought in.`
}

/** How much of the file was understood, counting the columns with something in them. */
export function matchedLine(sheets: readonly Pick<ImportSheet, 'kind' | 'columns'>[]): string {
  const lists = sheets.filter((s) => s.kind === 'students')
  if (!lists.length) return 'Choose which sheet holds your students.'
  const columns = lists.flatMap((s) => s.columns).filter((c) => c.filled > 0)
  const matched = columns.filter((c) => c.mappedTo !== null).length
  if (!matched) return 'We couldn’t match your columns. Choose what each one holds.'
  return `We matched ${matched} of ${columns.length} columns. Change any that aren’t right.`
}

const EXAMPLES = 2

/** A column's first different values, from the first rows of the file. */
export const columnExamples = ({ sampleRows }: Pick<ImportSheet, 'sampleRows'>, { index }: Pick<ImportColumn, 'index'>): string[] =>
  [...new Set(sampleRows.map((row) => (row[index] ?? '').trim()).filter(Boolean))].slice(0, EXAMPLES)
