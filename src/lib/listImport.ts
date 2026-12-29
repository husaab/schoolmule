// src/lib/listImport.ts
// Bringing in a school's own lists (Get started, Admin Panel → Bring in your
// lists): the fields a column can go to, what each screen says, and what may
// happen next. Pure, and tested in listImport.test.ts.
//
// The field keys and the problem codes are the server's too
// (services/listImport in the backend): change them on both sides.

import { gradeLabel, GRADE_CODES } from '@/lib/studentAccounts'
import { isApiError } from '@/services/apiClient'
import type {
  ImportApplied, ImportCheck, ImportColumn, ImportCounts, ImportInvites, ImportKind, ImportListItem, ImportProblem,
  ImportSheet, ImportStatus, ImportSummary, ReadField, SheetKind, SheetPatch, ValueMaps,
} from '@/services/types/listImport'

export const IMPORT_PATH = '/admin-panel/import'
export const importPath = (batchId: string): string => `${IMPORT_PATH}/${encodeURIComponent(batchId)}`

const count = (n: number, one: string, many: string): string => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`

// ── Kinds and fields ───────────────────────────────────────────────────────

export const IMPORT_KINDS: readonly ImportKind[] = ['students', 'staff', 'classes']

/** What a sheet can be. "unknown" is only ever where one starts. */
export const KIND_CHOICES: readonly { id: SheetKind; label: string }[] = [
  { id: 'students', label: 'Students' },
  { id: 'staff', label: 'Staff' },
  { id: 'classes', label: 'Classes' },
  { id: 'skip', label: 'Skip this sheet' },
]

export interface ImportField {
  key: string
  label: string
}
export interface FieldGroup {
  /** Null when the kind's fields need no headings. */
  label: string | null
  fields: readonly ImportField[]
}

const STUDENT_GROUPS: readonly FieldGroup[] = [
  {
    label: 'Student',
    fields: [
      { key: 'firstName', label: 'First name' },
      { key: 'lastName', label: 'Last name' },
      { key: 'name', label: 'Full name' },
      { key: 'grade', label: 'Grade' },
      { key: 'gender', label: 'Gender' },
      { key: 'dateOfBirth', label: 'Date of birth' },
      { key: 'oen', label: 'OEN' },
      { key: 'studentEmail', label: "Student's email" },
      { key: 'homeroomTeacher', label: 'Homeroom teacher' },
      { key: 'address', label: 'Home address' },
      { key: 'healthCardNumber', label: 'Health card number' },
      { key: 'medicalNotes', label: 'Medical and allergy notes' },
      { key: 'emergencyContact', label: 'Emergency contact' },
    ],
  },
  {
    label: 'Mother or first parent',
    fields: [
      { key: 'motherName', label: "Mother's name" },
      { key: 'motherEmail', label: "Mother's email" },
      { key: 'motherPhone', label: "Mother's phone" },
    ],
  },
  {
    label: 'Father or second parent',
    fields: [
      { key: 'fatherName', label: "Father's name" },
      { key: 'fatherEmail', label: "Father's email" },
      { key: 'fatherPhone', label: "Father's phone" },
    ],
  },
]

export const FIELDS: Record<ImportKind, readonly ImportField[]> = {
  students: STUDENT_GROUPS.flatMap((g) => g.fields),
  staff: [
    { key: 'firstName', label: 'First name' },
    { key: 'lastName', label: 'Last name' },
    { key: 'fullName', label: 'Full name' },
    { key: 'email', label: 'Email' },
    { key: 'role', label: 'Role' },
    { key: 'title', label: 'Job title' },
  ],
  classes: [
    { key: 'subject', label: 'Subject' },
    { key: 'grade', label: 'Grade' },
    { key: 'teacher', label: 'Teacher' },
    { key: 'section', label: 'Section' },
  ],
}

export const DONT_BRING_IN = "Don't bring in"

const isImportKind = (kind: SheetKind): kind is ImportKind => kind !== 'unknown' && kind !== 'skip'

/** The fields as the "Goes to" list shows them. */
export const fieldGroups = (kind: ImportKind): readonly FieldGroup[] =>
  kind === 'students' ? STUDENT_GROUPS : [{ label: null, fields: FIELDS[kind] }]

/** "busRoute" → "Bus route", for a field a newer server has. */
const spelled = (key: string): string => {
  const words = key.replace(/([A-Z])/g, ' $1').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export const fieldLabel = (kind: ImportKind, field: string): string =>
  FIELDS[kind].find((f) => f.key === field)?.label ?? spelled(field)

/** A label in the middle of a sentence. */
const inSentence = (label: string): string => (/^[A-Z]{2}/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1))

// ── What a sheet needs ─────────────────────────────────────────────────────

const NAME_FIELD: Partial<Record<ImportKind, { whole: string; label: string }>> = {
  students: { whole: 'name', label: "the student's name" },
  staff: { whole: 'fullName', label: 'the name' },
}
const REQUIRED: Record<ImportKind, readonly string[]> = {
  students: ['grade'],
  staff: ['email'],
  classes: ['subject', 'grade', 'teacher'],
}

/** What no column goes to yet: "the grade". A name can be one column, or a first and a last. */
export function stillNeeded(kind: ImportKind, columns: readonly ImportColumn[]): string[] {
  const has = (field: string) => columns.some((c) => c.mappedTo === field)
  const name = NAME_FIELD[kind]
  const needed: string[] = []
  if (name && !has(name.whole)) {
    const [first, last] = [has('firstName'), has('lastName')]
    if (!first && !last) needed.push(name.label)
    else if (!first) needed.push('the first name')
    else if (!last) needed.push('the last name')
  }
  return [...needed, ...REQUIRED[kind].filter((f) => !has(f)).map((f) => `the ${inSentence(fieldLabel(kind, f))}`)]
}

/** Several columns may go to these: "Address", "City" and "Postal code" are put together, in their order. */
const JOINED = ['address', 'medicalNotes', 'emergencyContact']

/** The names of fields that more than one column goes to, where only one can. */
export const doubledFields = (kind: ImportKind, columns: readonly ImportColumn[]): string[] =>
  FIELDS[kind].filter((f) => !JOINED.includes(f.key) && columns.filter((c) => c.mappedTo === f.key).length > 1).map((f) => f.label)

const andList = (parts: readonly string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`

/** What stops a sheet from being checked, in a line, or null. */
export function sheetSays(sheet: ImportSheet): string | null {
  if (sheet.kind === 'skip') return null
  if (!isImportKind(sheet.kind)) return 'Choose what this sheet holds, or skip it.'
  const needed = stillNeeded(sheet.kind, sheet.columns)
  if (needed.length) return `Still needed: ${andList(needed.map((n, i) => `${i ? 'one' : 'a column'} for ${n}`))}.`
  const [doubled] = doubledFields(sheet.kind, sheet.columns)
  return doubled ? `Two columns go to ${doubled}. Keep one of them.` : null
}

/** Why the lists can't be checked yet, or null when they can. */
export function checkBlocker(sheets: readonly ImportSheet[]): string | null {
  if (!sheets.length) return 'There is nothing to check.'
  if (sheets.every((s) => s.kind === 'skip')) return 'Every sheet is set to be skipped. Choose what at least one of them holds.'
  const waiting = sheets.map((s) => ({ s, says: sheetSays(s) })).filter((w) => w.says)
  if (!waiting.length) return null
  if (waiting.length > 1) return `${waiting.length} sheets still need something. Look for the notes above.`
  const [{ s, says }] = waiting
  return sheets.length === 1 ? says : `${sheetTitle(s, sheets)}: ${says}`
}

// ── A sheet on the screen ──────────────────────────────────────────────────

/** Names a spreadsheet program gives a sheet by itself. */
const PLAIN_SHEET_NAME = /^(sheet|feuil|feuille)\s?\d*$/i

/** "Students 2026.xlsx", with the sheet's name when the file has several or the name says something. */
export function sheetTitle(sheet: Pick<ImportSheet, 'fileName' | 'sheetName'>, sheets: readonly Pick<ImportSheet, 'fileName' | 'sheetName'>[]): string {
  if (!sheet.sheetName || /\.csv$/i.test(sheet.fileName)) return sheet.fileName
  const alone = sheets.filter((s) => s.fileName === sheet.fileName).length < 2
  return alone && PLAIN_SHEET_NAME.test(sheet.sheetName) ? sheet.fileName : `${sheet.fileName}, ${sheet.sheetName}`
}

const TYPE_WORDS: Record<string, string> = {
  email: 'email addresses',
  phone: 'phone numbers',
  date: 'dates',
  number: 'numbers',
  postal_code: 'postal codes',
}

/** "142 filled · email addresses": what is in a column, without showing any of it. */
export function columnNote({ filled, distinct, type }: Pick<ImportColumn, 'filled' | 'distinct' | 'type'>): string {
  if (!filled) return 'Empty'
  const what = TYPE_WORDS[type]
    ?? (type === 'text' && filled > 1 && distinct === 1 ? 'all the same'
      : type === 'text' && distinct <= filled / 2 ? count(distinct, 'different value', 'different values')
        : null)
  return [`${filled.toLocaleString('en-CA')} filled`, what].filter(Boolean).join(' · ')
}

/** The column's heading, or its letter in the spreadsheet when it has none: "Column C". */
export function columnName({ heading, index }: Pick<ImportColumn, 'heading' | 'index'>): string {
  const typed = (heading ?? '').replace(/\s+/g, ' ').trim()
  if (typed) return typed
  const first = Math.floor(index / 26)
  return `Column ${first ? String.fromCharCode(64 + first) : ''}${String.fromCharCode(65 + (index % 26))}`
}

/** Under this, a mapping is worth a second look. */
const SURE = 0.7

export const lookTwice = (column: Pick<ImportColumn, 'mappedTo' | 'confidence'>): boolean =>
  column.mappedTo !== null && column.confidence !== null && column.confidence < SURE

export const unsureColumns = (sheet: ImportSheet): number => (isImportKind(sheet.kind) ? sheet.columns.filter(lookTwice).length : 0)

export const SAMPLE_ROWS = 5

/** The first rows, a cell under each heading. Never more than five, whatever was sent. */
export const sampleOf = (sheet: Pick<ImportSheet, 'columns' | 'sampleRows'>): string[][] =>
  sheet.sampleRows.slice(0, SAMPLE_ROWS).map((row) => sheet.columns.map((c) => row[c.index] ?? ''))

// ── Values that were read ──────────────────────────────────────────────────

export const READ_FIELDS: readonly ReadField[] = ['grade', 'gender', 'role']

export interface Reading {
  field: ReadField
  values: { from: string; to: string | null }[]
}

/** How the values in this sheet's grade, gender and role columns were read; what we couldn't read comes first. */
export function readings(sheet: Pick<ImportSheet, 'kind' | 'columns' | 'valueMaps'>): Reading[] {
  if (!isImportKind(sheet.kind)) return []
  return READ_FIELDS.filter((field) => sheet.columns.some((c) => c.mappedTo === field)).flatMap((field) => {
    const values = Object.entries(sheet.valueMaps[field] ?? {}).map(([from, to]) => ({ from, to }))
    return values.length ? [{ field, values: [...values.filter((v) => v.to === null), ...values.filter((v) => v.to !== null)] }] : []
  })
}

const VALUE_CHOICES: Record<ReadField, { none: string; options: { value: string; label: string }[] }> = {
  grade: { none: 'Not a grade we have', options: GRADE_CODES.map((g) => ({ value: g, label: gradeLabel(g) })) },
  gender: { none: 'Leave blank', options: [{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }] },
  role: { none: 'Not sure', options: [{ value: 'TEACHER', label: 'Teacher' }, { value: 'ADMIN', label: 'Administrator' }] },
}

/** What a value can be read as; `none` is the choice for null. */
export const valueChoices = (field: ReadField) => VALUE_CHOICES[field]

// ── Changing a sheet ───────────────────────────────────────────────────────

/** Where every column goes, as it is sent. */
export const mappingOf = (columns: readonly ImportColumn[]): Record<number, string | null> =>
  Object.fromEntries(columns.map((c) => [c.index, c.mappedTo]))

/** The sheet as the admin just changed it, before the server has answered. */
export function withPatch(sheet: ImportSheet, patch: SheetPatch): ImportSheet {
  const next = { ...sheet }
  if (patch.kind && patch.kind !== sheet.kind) {
    const { kind } = patch
    next.kind = kind
    next.kindSource = 'admin'
    if (isImportKind(kind)) {
      const takes = (field: string | null) => FIELDS[kind].some((f) => f.key === field)
      next.columns = next.columns.map((c) => (takes(c.mappedTo) ? c : { ...c, mappedTo: null, confidence: null }))
    }
  }
  if (patch.headerRow !== undefined) next.headerRow = patch.headerRow
  const { mapping } = patch
  if (mapping) {
    next.columns = next.columns.map((c) => {
      const mappedTo = mapping[c.index] ?? null
      return mappedTo === c.mappedTo ? c : { ...c, mappedTo, confidence: mappedTo ? 1 : null }
    })
  }
  if (patch.valueMaps) next.valueMaps = patch.valueMaps
  return next
}

/** The sheet as the server has it now, without doubting again a column that is where it was. */
export const takeSheet = (mine: ImportSheet, theirs: ImportSheet): ImportSheet => ({
  ...theirs,
  columns: theirs.columns.map((c) => {
    const was = mine.columns.find((m) => m.index === c.index)
    return was && was.mappedTo === c.mappedTo ? { ...c, confidence: was.confidence } : c
  }),
})

/** Changes waiting to be saved, by sheet. */
export type SheetPatches = Record<string, SheetPatch>

/** Another kind, or headings in another row: the server works the columns out again. */
export const startsOver = (patch: SheetPatch | undefined): boolean => patch?.kind !== undefined || patch?.headerRow !== undefined

/** An older set of changes with a newer one over it. What was chosen for the columns goes when they start over. */
export function mergePatches(older: SheetPatches, newer: SheetPatches): SheetPatches {
  const merged = { ...older }
  for (const [sheetId, patch] of Object.entries(newer)) {
    const was = older[sheetId]
    merged[sheetId] = { ...(was && startsOver(patch) ? { kind: was.kind, headerRow: was.headerRow } : was), ...patch }
  }
  return merged
}

/** One value read another way. */
export const withReading = (maps: ValueMaps, field: ReadField, from: string, to: string | null): ValueMaps => ({
  ...maps,
  [field]: { ...maps[field], [from]: to },
})

// ── Counting ───────────────────────────────────────────────────────────────

const KIND_WORDS: Record<ImportKind, [one: string, many: string]> = {
  students: ['student', 'students'],
  staff: ['staff member', 'staff'],
  classes: ['class', 'classes'],
}

export const kindCount = (kind: ImportKind, n: number): string => count(n, ...KIND_WORDS[kind])

/** "142 students, 9 staff, 31 classes", or null when there is nothing to count. */
export function summaryLine(summary: ImportSummary | null | undefined): string | null {
  const parts = IMPORT_KINDS.filter((k) => summary?.[k]).map((k) => kindCount(k, summary?.[k] ?? 0))
  return parts.length ? parts.join(', ') : null
}

/** Rows of each kind in the sheets that stay. */
export const draftSummary = (sheets: readonly Pick<ImportSheet, 'kind' | 'rowCount'>[]): ImportCounts => {
  const rows = (kind: ImportKind) => sheets.filter((s) => s.kind === kind).reduce((n, s) => n + s.rowCount, 0)
  return { students: rows('students'), staff: rows('staff'), classes: rows('classes') }
}

export const appliedSummary = (counts: ImportApplied['counts']): ImportCounts =>
  ({ students: counts.students.created, staff: counts.staff.created, classes: counts.classes.created })

export function filledLine(counts: ImportApplied['counts']): string | null {
  const n = counts.students.filled ?? 0
  return n ? `Filled in blanks on ${kindCount('students', n)} who ${n === 1 ? 'was' : 'were'} already here.` : null
}

// ── Files ──────────────────────────────────────────────────────────────────

export const MAX_IMPORT_FILES = 6
const MAX_FILE_BYTES = 2 * 1024 * 1024
/** The file picker's `accept`. */
export const IMPORT_ACCEPT = '.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv'

function fileProblem({ name, size }: { name: string; size: number }): string | null {
  if (/\.xls$/i.test(name)) return `${name} is an older kind of Excel file. Save it as .xlsx and try again.`
  if (!/\.(xlsx|csv)$/i.test(name)) return `${name} isn't a spreadsheet. We read Excel (.xlsx) and CSV files.`
  if (!size) return `${name} is empty.`
  return size > MAX_FILE_BYTES ? `${name} is too big. Each file can be up to 2 MB.` : null
}

/** The files that can be sent, and a sentence for each one that can't. */
export function checkFiles<F extends { name: string; size: number }>(picked: readonly F[]): { files: F[]; problems: string[] } {
  const good = picked.filter((f) => !fileProblem(f))
  const over = good.slice(MAX_IMPORT_FILES)
  const problems = picked.map(fileProblem).filter((p): p is string => p !== null)
  if (over.length) problems.push(`You can bring in ${MAX_IMPORT_FILES} files at a time. ${andList(over.map((f) => f.name))} can go in next.`)
  return { files: good.slice(0, MAX_IMPORT_FILES), problems }
}

// ── A call that failed ─────────────────────────────────────────────────────

/** What apiClient says when the server gave no words of its own. */
const NO_WORDS = 'Something went wrong'

/** The server's sentence for a refusal; `fallback` when it broke, and a line about the connection when it wasn't reached. */
export function failureText(err: unknown, fallback: string): string {
  if (!isApiError(err)) return "We couldn't reach SchoolMule. Check your connection and try again."
  return err.status < 500 && err.message && err.message !== NO_WORDS ? err.message : fallback
}

// ── Problems ───────────────────────────────────────────────────────────────

/** Every reason a row (or a whole sheet) can't come in. The server uses these codes. */
export const PROBLEM_CODES = [
  'MISSING_NAME',
  'MISSING_GRADE',
  'GRADE_NOT_READ',
  'GRADE_OUTSIDE_RANGE',
  'MISSING_EMAIL',
  'BAD_EMAIL',
  'EMAIL_OTHER_SCHOOL',
  'EMAIL_NOT_ALLOWED',
  'BAD_PHONE',
  'BAD_DATE',
  'ROLE_NOT_READ',
  'MISSING_SUBJECT',
  'MISSING_TEACHER',
  'TEACHER_NOT_FOUND',
  'DUPLICATE_IN_FILE',
  'NO_MAPPING_FOR_REQUIRED',
  'NO_ACTIVE_TERM',
] as const
export type ProblemCode = (typeof PROBLEM_CODES)[number]

/** These are about a whole sheet or the school, so nothing can come in until they are dealt with. */
export const BLOCKING_CODES: readonly ProblemCode[] = ['NO_MAPPING_FOR_REQUIRED', 'NO_ACTIVE_TERM']

/** `field` is the field's name mid-sentence, `value` what is in the cell, in quotes; either can be ''. */
const SENTENCES: Record<ProblemCode, (field: string, value: string) => string> = {
  MISSING_NAME: () => 'There is no name in this row.',
  MISSING_GRADE: () => 'There is no grade in this row.',
  GRADE_NOT_READ: (_f, v) => (v ? `We couldn't read ${v} as a grade.` : "We couldn't read the grade."),
  GRADE_OUTSIDE_RANGE: (_f, v) => `${v && `${v}: `}SchoolMule covers JK to Grade 8 today.`,
  MISSING_EMAIL: () => 'There is no email in this row. Staff sign in with theirs.',
  BAD_EMAIL: (f, v) => (v ? `${v}${f && f !== 'email' ? ` (${f})` : ''} isn't a whole email address.` : `The ${f || 'email'} isn't a whole email address.`),
  EMAIL_OTHER_SCHOOL: (_f, v) => `${v ? `${v} belongs` : 'This email belongs'} to another school.`,
  EMAIL_NOT_ALLOWED: (_f, v) => `${v || 'This email'} can't be used for a staff account.`,
  BAD_PHONE: (f, v) => (v ? `${v}${f && ` (${f})`} isn't a phone number.` : `The ${f || 'phone number'} isn't a phone number.`),
  BAD_DATE: (f, v) => (v ? `We couldn't read ${v} as a date.` : `We couldn't read the ${f || 'date'}.`),
  ROLE_NOT_READ: (_f, v) => `We couldn't tell if ${v || 'this person'} is a teacher or an administrator.`,
  MISSING_SUBJECT: () => 'There is no subject in this row.',
  MISSING_TEACHER: () => 'There is no teacher in this row. Every class needs one.',
  TEACHER_NOT_FOUND: (_f, v) => `${v || 'This teacher'} isn't in your staff list or at your school yet.`,
  DUPLICATE_IN_FILE: () => 'This is in your lists more than once. Only the first one comes in.',
  NO_MAPPING_FOR_REQUIRED: (f) => `No column is chosen for ${f ? `the ${f}` : 'something every row needs'}.`,
  NO_ACTIVE_TERM: () => "Your school has no current term, so classes can't be made yet. Set one in School Settings.",
}

const isProblemCode = (code: string): code is ProblemCode => (PROBLEM_CODES as readonly string[]).includes(code)

export function problemText({ code, field, value, message }: ImportProblem, kind: SheetKind): string {
  if (!isProblemCode(code)) return message || "This row can't come in as it is."
  const label = field && isImportKind(kind) ? inSentence(fieldLabel(kind, field)) : ''
  return SENTENCES[code](label, value ? `“${value}”` : '')
}

/** How many problems there are beyond the `shown` first ones. The server lists 200 at most, but counts them all. */
export function problemsLeft({ counts, problems }: ImportCheck, shown: number): number {
  const counted = IMPORT_KINDS.reduce((n, k) => n + counts[k].problems, 0)
  return Math.max(0, Math.max(counted, problems.length) - Math.min(shown, problems.length))
}

/** Why the lists can't come in, or null when they can. A row with a problem is left out; it doesn't hold up the others. */
export function importBlocker(check: ImportCheck, fillBlanks: boolean, sheets: readonly ImportSheet[]): string | null {
  const blocking = check.problems.find((p) => (BLOCKING_CODES as readonly string[]).includes(p.code))
  if (blocking) return problemText(blocking, sheets.find((s) => s.sheetId === blocking.sheetId)?.kind ?? 'unknown')
  const total = (what: 'create' | 'already' | 'problems') => IMPORT_KINDS.reduce((n, k) => n + check.counts[k][what], 0)
  if (!total('create') && !(fillBlanks && check.counts.students.already)) {
    if (total('already')) return 'Everyone and everything in these lists is already here.'
    return total('problems') ? 'None of these rows can come in yet. Fix them in your file and bring it in again.' : 'There are no rows to bring in.'
  }
  return check.ready ? null : 'Something in these lists still needs fixing.'
}

// ── Afterwards ─────────────────────────────────────────────────────────────

const UNDO_MS = 30 * 86_400_000

export const canUndo = ({ status, appliedAt }: Pick<ImportListItem, 'status' | 'appliedAt'>, now: Date): boolean =>
  status === 'applied' && appliedAt !== null && now.getTime() - Date.parse(appliedAt) <= UNDO_MS

const STATES: Record<ImportStatus, { label: string; tone: 'todo' | 'done' | 'quiet' }> = {
  draft: { label: 'Not finished', tone: 'todo' },
  applied: { label: 'Brought in', tone: 'done' },
  undone: { label: 'Undone', tone: 'quiet' },
  failed: { label: "Didn't go through", tone: 'quiet' },
}
export const importState = (status: ImportStatus) => STATES[status]

const WHEN = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
/** "December 29 at 10:15 a.m." */
export const importTime = (iso: string): string => WHEN.format(new Date(iso))

export function invitesLine({ sent, refused }: ImportInvites): string {
  if (!sent && !refused) return 'Everyone has their invitation already.'
  const parts = sent ? [`${count(sent, 'invitation', 'invitations')} sent.`] : []
  if (refused) parts.push(`${refused} didn't go out: your school may have reached today's limit. Try ${refused === 1 ? 'it' : 'those'} again tomorrow.`)
  return parts.join(' ')
}

// Why undo leaves something alone. The server may send one of these or its own words.
const KEPT: Record<string, string> = {
  HAS_MARKS: 'has marks',
  HAS_ATTENDANCE: 'has attendance',
  ENROLMENT_CHANGED: 'classes changed since',
  HAS_SIGNED_IN: 'has signed in',
  HAS_STUDENTS: 'has students',
  CHANGED: 'changed since',
}
export const keptReason = (reason: string): string => KEPT[reason] ?? (!reason || /^[A-Z_]+$/.test(reason) ? KEPT.CHANGED : reason)
