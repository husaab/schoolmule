// src/lib/oneKindImport.ts
// One file of one kind, in a dialog over the page it is for: Students → Import
// students, and the same for staff and parents (Users) and for classes. The
// list import (lib/listImport) with everything else left out. Pure but for
// `readList`, which takes its calls.

import { IMPORT_KINDS, kindLabel } from '@/lib/listImport'
import type { ImportBatch, ImportCheck, ImportColumn, ImportKind, ImportSheet, SheetKind, SheetPatch } from '@/services/types/listImport'

/** The page with the dialog open, for a link from elsewhere (Muley, the app): "1", or the kind where the page has several. */
export const IMPORT_PARAM = 'import'

interface Words {
  /** The dialog's title, and the button that opens it. */
  title: string
  drop: string
  needs: string
  picker: string
  after: string
  /** When the file doesn't read like one. */
  unsure: string
}

export const ONE_KIND: Record<ImportKind, Words> = {
  students: {
    title: 'Import students',
    drop: 'Drop your student list here',
    needs: 'CSV or Excel, in whatever layout you keep it. It needs each student’s name and grade. Parents’ contact details can come in too.',
    picker: 'Your student list',
    after: 'You check everything before it is added to your school, and you can undo it afterwards. Up to 1,000 students and 2 MB.',
    unsure: 'This file doesn’t look like a list of students. If it is one, check where each column goes.',
  },
  staff: {
    title: 'Import staff',
    drop: 'Drop your staff list here',
    needs: 'CSV or Excel, in whatever layout you keep it. It needs each person’s name and email. Their role can come in too.',
    picker: 'Your staff list',
    after: 'You check everything first, and you can undo it afterwards. Nobody gets an email until you press Invite.',
    unsure: 'This file doesn’t look like a list of staff. If it is one, check where each column goes.',
  },
  parents: {
    title: 'Import parents',
    drop: 'Drop your list of parents here',
    needs: 'CSV or Excel, in whatever layout you keep it. It needs each parent’s email and their child’s name. A student list with the parents beside each child works too.',
    picker: 'Your list of parents',
    after: 'You check everything first, and you can undo it afterwards. Nobody gets an email until you press Invite.',
    unsure: 'This file doesn’t look like a list of parents. If it is one, check where each column goes.',
  },
  classes: {
    title: 'Import classes',
    drop: 'Drop your class list here',
    needs: 'CSV or Excel, in whatever layout you keep it. It needs each class’s subject, grade and teacher. The teachers have to be in SchoolMule first.',
    picker: 'Your class list',
    after: 'You check everything first, and you can undo it afterwards. The classes go into your current term.',
    unsure: 'This file doesn’t look like a list of classes. If it is one, check where each column goes.',
  },
}

/**
 * What has to change so that only this kind comes in. The person said the file
 * holds it, so when no sheet reads like it one of them is taken at their word,
 * and `sure` is false: its columns need a look.
 */
export function onlyKind(sheets: readonly Pick<ImportSheet, 'sheetId' | 'kind'>[], wanted: ImportKind): { changes: { sheetId: string; kind: ImportKind | 'skip' }[]; sure: boolean } {
  const sure = sheets.some((s) => s.kind === wanted)
  const guess = sure ? undefined : sheets.find((s) => s.kind === 'unknown') ?? sheets[0]
  const changes = sheets.flatMap((s) => {
    const kind = s.kind === wanted || s === guess ? wanted : 'skip' as const
    return s.kind === kind ? [] : [{ sheetId: s.sheetId, kind }]
  })
  return { changes, sure }
}

interface Calls {
  createBatch: (files: File[], expected: ImportKind) => Promise<ImportBatch>
  updateSheet: (batchId: string, sheetId: string, patch: SheetPatch) => Promise<ImportBatch>
  deleteBatch: (batchId: string) => Promise<unknown>
}

/** Reads the file and leaves only this kind in it. Nothing is left behind when that can't be done. */
export async function readList(file: File, wanted: ImportKind, { createBatch, updateSheet, deleteBatch }: Calls): Promise<{ batch: ImportBatch; sure: boolean }> {
  let batch = await createBatch([file], wanted)
  const { changes, sure } = onlyKind(batch.sheets, wanted)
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
export const inOrOut = (kind: ImportKind): readonly { id: SheetKind; label: string }[] => [
  { id: kind, label: kindLabel(kind) },
  { id: 'skip', label: 'Leave out' },
]

/** The dialog shows only its own kind. Others can be in the import when somebody put them there in another window: nobody would see them come in here. */
export const holdsMore = ({ counts }: Pick<ImportCheck, 'counts'>, wanted: ImportKind): boolean =>
  IMPORT_KINDS.some((kind) => kind !== wanted && counts[kind].create + (counts[kind].linked ?? 0) > 0)

/** "“Staff” and “Classes” in this file aren’t brought in.", or null. */
export function leftOutSheets(sheets: readonly Pick<ImportSheet, 'kind' | 'sheetName' | 'fileName'>[]): string | null {
  const names = sheets.filter((s) => s.kind === 'skip').map((s) => `“${s.sheetName ?? s.fileName}”`)
  if (!names.length) return null
  const last = names.pop()
  return `${names.length ? `${names.join(', ')} and ` : ''}${last} in this file ${names.length ? 'aren’t' : 'isn’t'} brought in.`
}

/** How much of the file was understood, counting the columns with something in them. */
export function matchedLine(sheets: readonly Pick<ImportSheet, 'kind' | 'columns'>[], wanted: ImportKind): string {
  const lists = sheets.filter((s) => s.kind === wanted)
  if (!lists.length) return `Choose which sheet holds your ${kindLabel(wanted).toLowerCase()}.`
  const columns = lists.flatMap((s) => s.columns).filter((c) => c.filled > 0)
  const matched = columns.filter((c) => c.mappedTo !== null).length
  if (!matched) return 'We couldn’t match your columns. Choose what each one holds.'
  return `We matched ${matched} of ${columns.length} columns. Change any that aren’t right.`
}

const EXAMPLES = 2

/** A column's first different values, from the first rows of the file. */
export const columnExamples = ({ sampleRows }: Pick<ImportSheet, 'sampleRows'>, { index }: Pick<ImportColumn, 'index'>): string[] =>
  [...new Set(sampleRows.map((row) => (row[index] ?? '').trim()).filter(Boolean))].slice(0, EXAMPLES)
