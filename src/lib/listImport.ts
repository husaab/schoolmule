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
  ImportAdmin, ImportCheck, ImportClass, ImportColumn, ImportCounts, ImportInvites, ImportKind, ImportListItem, ImportProblem,
  ImportSheet, ImportStatus, ImportSummary, KeptRecord, NameOrder, NewPerson, ReadField, SheetKind, SheetPatch, ValueMaps,
} from '@/services/types/listImport'
import type { SchoolYear } from '@/services/types/schoolYear'

export const IMPORT_PATH = '/admin-panel/import'
/** The imports so far, on that page. */
export const YOUR_IMPORTS_PATH = `${IMPORT_PATH}#imports`
/** The privacy policy's AI section: what an import sends to OpenAI. */
export const AI_PRIVACY_PATH = '/privacy#ai'

export const importPath = (batchId: string): string => `${IMPORT_PATH}/${encodeURIComponent(batchId)}`

const count = (n: number, one: string, many: string): string => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`

// ── Kinds and fields ───────────────────────────────────────────────────────

export const IMPORT_KINDS: readonly ImportKind[] = ['students', 'staff', 'parents', 'classes']

/** What a sheet can be. "unknown" is only ever where one starts. */
export const KIND_CHOICES: readonly { id: SheetKind; label: string }[] = [
  { id: 'students', label: 'Students' },
  { id: 'staff', label: 'Staff' },
  { id: 'parents', label: 'Parents' },
  { id: 'classes', label: 'Classes' },
  { id: 'skip', label: 'Skip this sheet' },
]

export const kindLabel = (kind: ImportKind): string => KIND_CHOICES.find((k) => k.id === kind)?.label ?? kind

/** Said where lists would go into a school year that isn't the current one. */
export function yearNote(year: { id: string; label: string } | null | undefined, years: readonly Pick<SchoolYear, 'schoolYearId' | 'label' | 'isActive'>[]): string | null {
  const known = years.find((y) => y.schoolYearId === year?.id)
  if (!year || !known || known.isActive) return null
  const current = years.find((y) => y.isActive)
  return `These lists go into ${year.label}, which isn’t the current school year${current ? ` (${current.label})` : ''}.`
}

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
      { key: 'section', label: 'Class section' },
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

const PARENT_GROUPS: readonly FieldGroup[] = [
  {
    label: 'Child',
    fields: [
      { key: 'childName', label: "Child's full name" },
      { key: 'childFirstName', label: "Child's first name" },
      { key: 'childLastName', label: "Child's last name" },
      { key: 'grade', label: "Child's grade" },
    ],
  },
  ...([['parent', 'Parent', "Parent's", 'Relation to the child'], ['second', 'Second parent', "Second parent's", "Second parent's relation to the child"]] as const).map(([who, label, whose, relation]) => ({
    label,
    fields: [
      { key: `${who}Name`, label: `${whose} full name` },
      { key: `${who}FirstName`, label: `${whose} first name` },
      { key: `${who}LastName`, label: `${whose} last name` },
      { key: `${who}Email`, label: `${whose} email` },
      { key: `${who}Phone`, label: `${whose} phone` },
      { key: `${who}Relation`, label: relation },
    ],
  })),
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
  parents: PARENT_GROUPS.flatMap((g) => g.fields),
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
  kind === 'students' ? STUDENT_GROUPS : kind === 'parents' ? PARENT_GROUPS : [{ label: null, fields: FIELDS[kind] }]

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

const NAME_FIELD: Partial<Record<ImportKind, { whole: string; first: string; last: string; whose: string; label: string }>> = {
  students: { whole: 'name', first: 'firstName', last: 'lastName', whose: 'the', label: "the student's name" },
  staff: { whole: 'fullName', first: 'firstName', last: 'lastName', whose: 'the', label: 'the name' },
  parents: { whole: 'childName', first: 'childFirstName', last: 'childLastName', whose: "the child's", label: "the child's name" },
}
const REQUIRED: Record<ImportKind, readonly string[]> = {
  students: ['grade'],
  staff: ['email'],
  parents: ['parentEmail'],
  classes: ['subject', 'grade', 'teacher'],
}

/** What no column goes to yet: "the grade". A name can be one column, or a first and a last. */
export function stillNeeded(kind: ImportKind, columns: readonly ImportColumn[]): string[] {
  const has = (field: string) => columns.some((c) => c.mappedTo === field)
  const name = NAME_FIELD[kind]
  const needed: string[] = []
  if (name && !has(name.whole)) {
    const [first, last] = [has(name.first), has(name.last)]
    if (!first && !last) needed.push(name.label)
    else if (!first) needed.push(`${name.whose} first name`)
    else if (!last) needed.push(`${name.whose} last name`)
  }
  return [...needed, ...REQUIRED[kind].filter((f) => !has(f)).map((f) => `the ${inSentence(fieldLabel(kind, f))}`)]
}

const andList = (parts: readonly string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`

/** What stops a sheet from being checked, in a line, or null. */
export function sheetSays(sheet: ImportSheet): string | null {
  if (sheet.kind === 'skip') return null
  if (!isImportKind(sheet.kind)) return 'Choose what this sheet holds, or skip it.'
  const needed = stillNeeded(sheet.kind, sheet.columns)
  return needed.length ? `Still needed: ${andList(needed.map((n, i) => `${i ? 'one' : 'a column'} for ${n}`))}.` : null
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

/** "3 rows above the headings were not read", so a list cut short doesn't go unnoticed. */
export const skippedLine = (n: number | undefined): string | null =>
  (n ? `${count(n, 'row', 'rows')} above the headings ${n === 1 ? 'was' : 'were'} not read` : null)

/** Rows the headings can be moved to: the first ten, the one chosen and the one that was found. Zero: the list starts straight away. */
export const headingRows = (chosen: number, found: number | undefined): number[] =>
  [...new Set([...Array.from({ length: 11 }, (_, i) => i), found ?? chosen, chosen])].sort((a, b) => a - b)

const WHOLE_NAMES = ['name', 'fullName', 'childName', 'parentName']
/** How the names are written, on a sheet that has whole names in one column; null on any other. */
export const namesAreWritten = ({ nameOrder, columns }: Pick<ImportSheet, 'nameOrder' | 'columns'>): NameOrder | null =>
  (nameOrder && columns.some((c) => c.mappedTo !== null && WHOLE_NAMES.includes(c.mappedTo)) ? nameOrder : null)

const LONGEST_HEADING = 80
const headingOf = ({ heading }: Pick<ImportColumn, 'heading'>): string => (heading ?? '').replace(/\s+/g, ' ').trim()

/** The whole heading, for the one that `columnName` cut short. */
export const columnTitle = (column: Pick<ImportColumn, 'heading' | 'index'>): string | undefined =>
  (Array.from(headingOf(column)).length > LONGEST_HEADING ? headingOf(column) : undefined)

/** The column's heading, or its letter in the spreadsheet when it has none: "Column C". A heading can be a paragraph: it is cut at 80 characters. */
export function columnName(column: Pick<ImportColumn, 'heading' | 'index'>): string {
  const { index } = column
  const typed = headingOf(column)
  if (typed) return columnTitle(column) ? `${Array.from(typed).slice(0, LONGEST_HEADING - 1).join('').trimEnd()}…` : typed
  const first = Math.floor(index / 26)
  return `Column ${first ? String.fromCharCode(64 + first) : ''}${String.fromCharCode(65 + (index % 26))}`
}

/** Under this, a mapping is worth a second look. */
const SURE = 0.7

export const lookTwice = (column: Pick<ImportColumn, 'mappedTo' | 'confidence'>): boolean =>
  column.mappedTo !== null && column.confidence !== null && column.confidence < SURE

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

/** The values as they stood when they were first drawn, so one that was just set doesn't move away. As they come once there are others. */
export function keepPlaces(before: Reading['values'], now: Reading['values']): Reading['values'] {
  const read = new Map(now.map((v) => [v.from, v]))
  const kept = before.flatMap((v) => read.get(v.from) ?? [])
  return kept.length === before.length && kept.length === now.length ? kept : now
}

const GRADE_WORD = /^(?:grade|grades|gr\.?|g|year|yr\.?|level|class|niveau|ann[ée]e)[ .:#-]*(?=\d|[a-z])/i
const KINDERGARTEN = /^(?:(?:[js]k|[js]r\.? ?k(?:indergarten|g)?|(?:junior|senior) (?:kindergarten|kg|k)|kg ?[12]|k[12]|maternelle|jardin(?: d.enfants)?)(?![a-zà-ÿ0-9])|[js]k(?=[a-zà-ÿ]$))/i
const NUMBER = /^(\d{1,2})(?:\.0+)?(?:st|nd|rd|th|[eè]re|[eè]me|re|[eèé])?(?!\d)( (?:grade|ann[ée]e))?/i
const IN_WORDS = /^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)(?: grade)?(?![a-zà-ÿ])/i

/** "Gr. 4A" → "A", "Grade 4 Blue" → "Blue": readGrade in the backend's services/listImport/values.js, for the section only. */
function sectionInGrade(raw: string): string | null {
  const text = raw.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim()
  const rest = text.replace(GRADE_WORD, '')
  const [kindergarten, number, words] = [KINDERGARTEN, NUMBER, IN_WORDS].map((form) => form.exec(rest))
  const grade = kindergarten ?? (number && Number(number[1]) >= 1 && Number(number[1]) <= 12 ? number : null) ?? words
  if (!grade || text.length > 60) return null
  const after = rest.slice(grade[0].length).replace(/[()[\]]/g, ' ').replace(/^[\s\-–—/:,.]+|[\s\-–—/:,.]+$/g, '').replace(/^(?:section|sec\.?|room|class)\s+/i, '').trim()
  if (!after || /^(?:jk|sk|kg?)$/i.test(after)) return null // "JK/SK" is a split class
  if (/^\p{L}$/u.test(after)) return after.toUpperCase()
  // "Grade 4 Blue" says it is a grade; "4 boxes" doesn't.
  const saysGrade = rest !== text || grade !== number || Boolean(number?.[2])
  return (saysGrade || /^(?:boys|girls)$/i.test(after)) && /^[\p{L}' ]{1,20}$/u.test(after) ? after : null
}

/** The section in a grade's text, which is kept whatever the grade is read as. A section column says it instead where there is one. */
export const sectionKept = (sheet: Pick<ImportSheet, 'columns'>, field: ReadField, from: string): string | null =>
  (field === 'grade' && !sheet.columns.some((c) => c.mappedTo === 'section') ? sectionInGrade(from) : null)

/** What is worth a look on a sheet that could go on as it is: columns we weren't sure of, and values that will leave their rows out. */
export function sheetDoubts(sheet: ImportSheet): string | null {
  if (!isImportKind(sheet.kind)) return null
  const unread = (field: ReadField) => readings(sheet).find((r) => r.field === field)?.values.filter((v) => v.to === null).length ?? 0
  const [columns, grades, roles] = [sheet.columns.filter(lookTwice).length, unread('grade'), unread('role')]
  const parts = [
    columns && `${count(columns, 'column', 'columns')} we're not sure about`,
    grades && `${count(grades, 'grade', 'grades')} we couldn't read`,
    roles && `${count(roles, 'role', 'roles')} we couldn't read`,
  ].filter((p): p is string => Boolean(p))
  return parts.length ? `Worth a look before you go on: ${andList(parts)}.` : null
}

const VALUE_CHOICES: Record<ReadField, { none: string; options: { value: string; label: string }[] }> = {
  grade: { none: 'Not a grade we have', options: GRADE_CODES.map((g) => ({ value: g, label: gradeLabel(g) })) },
  gender: { none: 'Leave blank', options: [{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }] },
  role: { none: 'Not sure', options: [{ value: 'TEACHER', label: 'Teacher' }, { value: 'ADMIN', label: 'Administrator' }] },
}

/** What a value can be read as; `none` is the choice for null. `grades` are the school's own (useSchoolGrades). */
export const valueChoices = (field: ReadField, grades?: readonly string[]) => {
  const all = VALUE_CHOICES[field]
  return field === 'grade' && grades ? { ...all, options: all.options.filter((o) => grades.includes(o.value)) } : all
}

// ── Changing a sheet ───────────────────────────────────────────────────────

/** Several columns may go to these: "Address", "City" and "Postal code" are put together, in their order, and so are "Child 1" and "Child 2". */
const JOINED = ['address', 'medicalNotes', 'emergencyContact', 'childName']

/** One column to a field. Another column that had it lets go of it. */
export function sendTo(columns: readonly ImportColumn[], index: number, field: string | null): { mapping: Record<number, string | null>; letGo: ImportColumn | null } {
  const letGo = field && !JOINED.includes(field) ? columns.find((c) => c.mappedTo === field && c.index !== index) ?? null : null
  return { mapping: { ...(letGo && { [letGo.index]: null }), [index]: field }, letGo }
}

/** Value maps with some values read another way. */
export const withValues = (maps: ValueMaps, changes: ValueMaps): ValueMaps => {
  const next = { ...maps }
  for (const field of READ_FIELDS) if (changes[field]) next[field] = { ...maps[field], ...changes[field] }
  return next
}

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
  if (patch.nameOrder) next.nameOrder = patch.nameOrder
  const { mapping } = patch
  if (mapping) {
    next.columns = next.columns.map((c) => {
      const mappedTo = mapping[c.index]
      return mappedTo === undefined ? c : { ...c, mappedTo, confidence: mappedTo ? 1 : null }
    })
  }
  if (patch.valueMaps) next.valueMaps = withValues(sheet.valueMaps, patch.valueMaps)
  return next
}

// ── Counting ───────────────────────────────────────────────────────────────

const KIND_WORDS: Record<ImportKind, [one: string, many: string]> = {
  students: ['student', 'students'],
  staff: ['staff member', 'staff'],
  parents: ['parent', 'parents'],
  classes: ['class', 'classes'],
}

export const kindCount = (kind: ImportKind, n: number): string => count(n, ...KIND_WORDS[kind])

/** "142 students, 9 staff, 31 classes", or null when there is nothing to count. */
export function summaryLine(counts: Partial<ImportCounts> | null | undefined): string | null {
  const parts = IMPORT_KINDS.filter((k) => counts?.[k]).map((k) => kindCount(k, counts?.[k] ?? 0))
  return parts.length ? parts.join(', ') : null
}

/** Parents who had an account before the import, and their children now. */
export const linkedLine = (n: number): string => `${count(n, 'parent', 'parents')} who already had an account ${n === 1 ? 'was' : 'were'} linked to their children.`

/** Rows of each kind in the sheets that stay. */
export const rowCounts = (sheets: readonly Pick<ImportSheet, 'kind' | 'rowCount'>[]): ImportCounts => {
  const rows = (kind: ImportKind) => sheets.filter((s) => s.kind === kind).reduce((n, s) => n + s.rowCount, 0)
  return { students: rows('students'), staff: rows('staff'), parents: rows('parents'), classes: rows('classes') }
}

/** What an import in the list holds: its rows, or what it made once it came in. Null when the server hasn't said. */
export const listCounts = ({ status, summary }: Pick<ImportListItem, 'status' | 'summary'>): ImportCounts | null =>
  (status === 'applied' || status === 'undone' ? summary?.created : summary?.rows) ?? null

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

/** Why the lists can't come in on the check they were given, so that they have to be checked again; null for any other failure. */
export function checkIsOld(err: unknown): string | null {
  if (!isApiError(err)) return null
  // Something stops the whole import since: the server says what.
  if (err.code === 'NOT_READY') return `Nothing was brought in. ${failureText(err, 'Something in these lists needs fixing.')} Then check again.`
  if (err.code !== 'CHECK_AGAIN') return null
  return 'Something changed since you checked, at your school or in these lists, so nothing was brought in. Check again to see what is different.'
}

/** The server may still be at work: nobody answered, or something in between gave up waiting. */
const NO_ANSWER = [408, 502, 503, 504]

/** An undo that failed, once the import turned out to be as it was. */
export const undoFailure = (err: unknown): string =>
  (!isApiError(err) || NO_ANSWER.includes(err.status)
    ? "It isn't undone yet. Refresh in a minute."
    : failureText(err, "The import couldn't be undone. Nothing was changed. Try again in a minute."))

/** Unfinished imports a school can have. The server says no to more. */
const MAX_OPEN_DRAFTS = 5

export interface DropFailure<F> {
  text: string
  /** The files that weren't the trouble, when we know which one was. */
  others: F[]
  /** The same files may do better in a moment. */
  retry: boolean
  /** There is an import to finish first. */
  tooMany: boolean
}

/** What to say about a drop that failed. The server gives a file's place in the drop, never its name. */
export function dropFailure<F extends { name: string }>(err: unknown, files: readonly F[]): DropFailure<F> {
  const answer = isApiError(err) ? err : null
  if (answer?.code === 'TOO_MANY_DRAFTS') {
    return { text: `You have ${MAX_OPEN_DRAFTS} imports in progress. Finish or remove one first.`, others: [], retry: true, tooMany: true }
  }
  if (answer?.code === 'BUSY') return { text: "We're reading other lists right now. Try again in a moment.", others: [], retry: true, tooMany: false }
  // Another admin's files: these are fine in a minute.
  if (answer?.code === 'DROP_IN_PROGRESS') return { text: failureText(err, 'Your school is already reading a drop. Wait for it to finish.'), others: [], retry: true, tooMany: false }
  const text = failureText(err, "We couldn't read that. Try again in a minute.")
  const at = (answer?.data as { file?: unknown } | null)?.file
  const file = typeof at === 'number' ? files[at] : undefined
  // A refusal is about the files themselves: the same ones would be refused again.
  const retry = !answer || answer.status >= 500
  return retry || !file ? { text, others: [], retry, tooMany: false } : { text: `${file.name}: ${text}`, others: files.filter((f) => f !== file), retry, tooMany: false }
}

// ── Problems ───────────────────────────────────────────────────────────────

/** Everything that can be wrong with a row, a value in it, or a whole sheet. The server uses these codes. */
export const PROBLEM_CODES = [
  'MISSING_NAME',
  'MISSING_GRADE',
  'GRADE_NOT_READ',
  'GRADE_OUTSIDE_RANGE', 'GRADE_NOT_OFFERED',
  'MISSING_EMAIL',
  'BAD_EMAIL',
  'EMAIL_OTHER_SCHOOL',
  'EMAIL_NOT_ALLOWED',
  'EMAIL_HELD_BY_OTHER',
  'BAD_PHONE',
  'BAD_DATE',
  'GENDER_NOT_READ',
  'STUDENT_EMAIL_NOT_ALLOWED',
  'ALREADY_AS_OTHER_ROLE',
  'ROLE_NOT_READ',
  'MISSING_SUBJECT',
  'MISSING_TEACHER',
  'TEACHER_NOT_FOUND',
  'HOMEROOM_NOT_FOUND',
  'TEACHER_DOES_NOT_TEACH',
  'CLASS_EXISTS_OTHER_TEACHER',
  'DUPLICATE_IN_FILE',
  'POSSIBLE_DUPLICATE',
  'POSSIBLE_DUPLICATE_STAFF',
  'OEN_OF_ANOTHER',
  'OEN_SHARED',
  'OEN_UNUSUAL',
  'SECTION_CONFLICT',
  'SECTION_NOT_READ',
  'SAME_NAME_OTHER_GRADE',
  'ALREADY_HERE_UNSURE',
  'ROWS_WITHOUT_MAPPED_DATA',
  'ENCODING_UNSURE',
  'NO_MAPPING_FOR_REQUIRED',
  'NO_ACTIVE_TERM',
  'STAFF_LIMIT',
  'TOO_MANY_PLACES',
  'MISSING_PARENT_EMAIL',
  'CHILD_MISSING',
  'CHILD_NOT_FOUND',
  'CHILD_SEVERAL',
  'CHILD_OTHER_GRADE',
  'EMAIL_IS_STUDENTS',
  'PARENT_ACCOUNT_CLOSED',
  'ONE_EMAIL_TWO_PARENTS',
  'PARENT_TAKEN_OFF',
] as const
export type ProblemCode = (typeof PROBLEM_CODES)[number]

/** These are about a whole sheet or the school, so nothing can come in until they are dealt with. */
export const BLOCKING_CODES: readonly ProblemCode[] = ['NO_MAPPING_FOR_REQUIRED', 'NO_ACTIVE_TERM', 'STAFF_LIMIT', 'TOO_MANY_PLACES']

/** "14 rows had text only in columns that aren't brought in." */
const unreadLine = (n: number): string => `${n ? count(n, 'row', 'rows') : 'Some rows'} had text only in columns that aren't brought in.`

/** The server's sentence, after what it is about unless it says so itself. */
const about = (value: string, message: string): string => (value && !message.includes(value) ? `${value}: ${message}` : message)

/**
 * `field` is the field's name mid-sentence, `value` what is in the cell, in quotes,
 * `message` the server's words; any can be ''. A code that uses `message` has
 * several reasons and only the server knows which: ours is for an answer
 * without one, and true of them all.
 */
const SENTENCES: Record<ProblemCode, (field: string, value: string, message: string) => string> = {
  MISSING_NAME: () => 'There is no full name in this row.',
  MISSING_GRADE: () => 'There is no grade in this row.',
  GRADE_NOT_READ: (_f, v) => (v ? `We couldn't read ${v} as a grade.` : "We couldn't read the grade."),
  GRADE_OUTSIDE_RANGE: (_f, v) => `${v && `${v}: `}SchoolMule starts at JK.`,
  GRADE_NOT_OFFERED: (_f, v) => v ? `${v}: your school doesn't have this grade on SchoolMule. Turn on high school, or raise your highest grade, in School Settings.` : "Your school doesn't have this grade on SchoolMule. Turn on high school, or raise your highest grade, in School Settings.",
  MISSING_EMAIL: () => 'There is no email in this row. Staff sign in with theirs.',
  BAD_EMAIL: (f, v) => (v ? `${v}${f && f !== 'email' ? ` (${f})` : ''} isn't a whole email address.` : `The ${f || 'email'} isn't a whole email address.`),
  EMAIL_OTHER_SCHOOL: (_f, v) => `${v ? `${v} belongs` : 'This email belongs'} to another school.`,
  EMAIL_NOT_ALLOWED: (_f, v, m) => about(v, m || "This email can't be used for an account."),
  EMAIL_HELD_BY_OTHER: (_f, v, m) => about(v, m || 'This email is on someone else. Everyone needs their own email.'),
  BAD_PHONE: (f, v) => (v ? `${v}${f && ` (${f})`} isn't a phone number.` : `The ${f || 'phone number'} isn't a phone number.`),
  BAD_DATE: (f, v) => (v ? `We couldn't read ${v} as a date.` : `We couldn't read the ${f || 'date'}.`),
  GENDER_NOT_READ: (_f, v) => (v ? `We couldn't read ${v} as a gender.` : "We couldn't read the gender."),
  STUDENT_EMAIL_NOT_ALLOWED: (_f, v, m) => about(v, m || "This address can't be used for the student."),
  ALREADY_AS_OTHER_ROLE: (_f, v, m) => about(v, m || 'This email is at your school already as a parent, or as an account that is waiting or archived.'),
  ROLE_NOT_READ: (_f, v) => `We couldn't tell if ${v || 'this person'} is a teacher or an administrator.`,
  MISSING_SUBJECT: () => 'There is no subject in this row.',
  MISSING_TEACHER: () => 'There is no teacher in this row. Every class needs one.',
  TEACHER_NOT_FOUND: (_f, v, m) => m || `${v || 'This teacher'} isn't in your staff list or at your school yet.`,
  HOMEROOM_NOT_FOUND: (_f, v, m) => m || `${v ? `${v} (homeroom teacher)` : 'This homeroom teacher'} isn't in your staff list or at your school yet.`,
  TEACHER_DOES_NOT_TEACH: (_f, v, m) => m || `${v || 'This person'} is at your school, but their account isn't marked as teaching.`,
  DUPLICATE_IN_FILE: (_f, v) => `${v && `${v}: `}This is in your lists more than once, so this row is left out.`,
  POSSIBLE_DUPLICATE: (_f, v, m) => about(v, m || 'This may be a student you already have. The row comes in as a new student.'),
  POSSIBLE_DUPLICATE_STAFF: (_f, v, m) => about(v, m || 'This person may have an account here already, with another email. This row makes a second one.'),
  OEN_OF_ANOTHER: (_f, v, m) => about(v, m || 'This OEN is on another student. Check both.'),
  OEN_UNUSUAL: (_f, v) => about(v, "This doesn't look like an OEN. It was kept as written."),
  SECTION_CONFLICT: (_f, v, m) => about(v, m || "The grade and the section column don't say the same section. The section column was used."),
  SECTION_NOT_READ: (_f, v, m) => about(v, m || "We couldn't read this as a section."),
  ALREADY_HERE_UNSURE: (_f, v) => about(v, 'A student with a similar name is already here, so this row was not brought in. If this is a different child, add them by hand.'),
  OEN_SHARED: (_f, v, m) => about(v, m || 'More than one student has this OEN. Check them all.'),
  SAME_NAME_OTHER_GRADE: (_f, v, m) => about(v, m || 'A student with this name is already here in another grade. If this is the same child, change their grade there instead.'),
  // Its value is the teacher in the file, not the one who has the class.
  CLASS_EXISTS_OTHER_TEACHER: (_f, _v, m) => m || 'Your school has this class already, with another teacher. It was left as it is.',
  // Its value is the number of rows.
  ROWS_WITHOUT_MAPPED_DATA: (_f, v) => unreadLine(Number(v.replace(/\D/g, ''))),
  ENCODING_UNSURE: (_f, _v, m) => m || 'Some names may not have been read correctly. Save the file as .xlsx or UTF-8 and bring it in again.',
  NO_MAPPING_FOR_REQUIRED: (f) => `No column is chosen for ${f ? `the ${f}` : 'something every row needs'}.`,
  NO_ACTIVE_TERM: () => "Your school has no current term, so classes can't be made yet. Set one in School Settings, or skip the class list for now.",
  // Their values are numbers, which the server's words have already.
  STAFF_LIMIT: (_f, _v, m) => m || "Your school can't add this many staff today. Bring in fewer now, and the others tomorrow.",
  TOO_MANY_PLACES: (_f, _v, m) => m || 'These lists put too many students in too many classes at one time. Bring in fewer at a time.',
  MISSING_PARENT_EMAIL: () => 'There is no email for this parent. Parents sign in with theirs.',
  CHILD_MISSING: () => 'There is no child in this row.',
  CHILD_NOT_FOUND: (_f, v) => `We couldn't find ${v || 'this child'} among your students.`,
  CHILD_SEVERAL: (_f, v) => `Your school has more than one student called ${v || 'this'}.`,
  CHILD_OTHER_GRADE: (_f, v) => `${v || 'This child'} is at your school in another grade than your list says.`,
  EMAIL_IS_STUDENTS: (_f, v) => `${v || 'This email'} is a student's own. A parent needs theirs.`,
  PARENT_ACCOUNT_CLOSED: (_f, v, m) => about(v, m || "This email has an account at your school that can't be linked to a child right now."),
  PARENT_TAKEN_OFF: (_f, v) => `Your school took ${v || 'this parent'} off this child, so the list doesn't put them back.`,
  ONE_EMAIL_TWO_PARENTS: (_f, v) => `${v || 'This email'} is beside two parents. They share one account, in the first one's name.`,
}

const isProblemCode = (code: string): code is ProblemCode => (PROBLEM_CODES as readonly string[]).includes(code)

/** What is wrong, after the row's own name on the page (`name`), which is not said again. */
export function problemText({ code, field, value, message, name }: ImportProblem, kind: SheetKind): string {
  if (!isProblemCode(code)) return message || "This row can't come in as it is."
  const label = field && isImportKind(kind) ? inSentence(fieldLabel(kind, field)) : ''
  return SENTENCES[code](label, value && value !== name ? `“${value}”` : '', message)
}

/** About a whole sheet, and hold nothing up: rows with nothing in a column that is brought in, or text that may have been read wrongly. In no list. */
const NOTES: readonly string[] = ['ROWS_WITHOUT_MAPPED_DATA', 'ENCODING_UNSURE'] satisfies ProblemCode[]
/** Not brought in, but counted as already here and not as left out. */
const UNSURE: readonly string[] = ['ALREADY_HERE_UNSURE'] satisfies ProblemCode[]
/** These are about who a student is, or which section is theirs. The row comes in, and its sentence says what became of the value. */
const WHO_IS_WHO: readonly string[] = ['POSSIBLE_DUPLICATE', 'SAME_NAME_OTHER_GRADE', 'OEN_OF_ANOTHER', 'OEN_SHARED', 'OEN_UNUSUAL', 'SECTION_CONFLICT', 'SECTION_NOT_READ'] satisfies ProblemCode[]
/** Staff who come in and may have an account here already. */
const PEOPLE: readonly string[] = ['POSSIBLE_DUPLICATE_STAFF'] satisfies ProblemCode[]
/** On a list of parents: the row comes in without the child or the parent this names. */
const PARTLY: readonly string[] = [
  'MISSING_PARENT_EMAIL', 'CHILD_NOT_FOUND', 'CHILD_SEVERAL', 'CHILD_OTHER_GRADE', 'EMAIL_IS_STUDENTS', 'PARENT_ACCOUNT_CLOSED', 'ONE_EMAIL_TWO_PARENTS', 'PARENT_TAKEN_OFF',
  'MISSING_NAME', 'EMAIL_OTHER_SCHOOL', 'EMAIL_NOT_ALLOWED', 'EMAIL_HELD_BY_OTHER',
] satisfies ProblemCode[]
/** These only ever leave a value blank. */
const ONLY_A_VALUE: readonly string[] = ['BAD_PHONE', 'BAD_DATE', 'GENDER_NOT_READ', 'STUDENT_EMAIL_NOT_ALLOWED', 'HOMEROOM_NOT_FOUND'] satisfies ProblemCode[]
/** These leave out a row of these kinds, and only a value of a student. */
const ROW_OR_VALUE: readonly { code: ProblemCode; kinds: readonly ImportKind[] }[] = [{ code: 'BAD_EMAIL', kinds: ['staff', 'parents'] }, { code: 'TEACHER_DOES_NOT_TEACH', kinds: ['classes'] }]

const isBlocking = ({ code }: ImportProblem): boolean => (BLOCKING_CODES as readonly string[]).includes(code)

const LISTS = ['blocking', 'notes', 'leftOut', 'unsure', 'whoIsWho', 'people', 'partly', 'withoutValue', 'others'] as const
type ProblemListName = (typeof LISTS)[number]

function listOf(problem: ImportProblem): ProblemListName {
  const { code, row, rowComesIn } = problem
  if (isBlocking(problem)) return 'blocking'
  if (NOTES.includes(code)) return 'notes'
  if (UNSURE.includes(code)) return 'unsure'
  if (!rowComesIn && row !== null) return 'leftOut'
  if (WHO_IS_WHO.includes(code)) return 'whoIsWho'
  if (PEOPLE.includes(code)) return 'people'
  if (PARTLY.includes(code)) return 'partly'
  return ONLY_A_VALUE.includes(code) || ROW_OR_VALUE.some((r) => r.code === code) ? 'withoutValue' : 'others'
}

/**
 * What stops everything, the notes about a sheet, the rows left out, the ones
 * that may be a student who is here, the students, the staff and the parents to
 * make sure of, the rows that come in without the value that is wrong, and what a newer
 * server says that this page has no list for.
 */
export const splitProblems = (problems: readonly ImportProblem[]): Record<ProblemListName, ImportProblem[]> => {
  const lists = Object.fromEntries(LISTS.map((name) => [name, [] as ImportProblem[]])) as Record<ProblemListName, ImportProblem[]>
  for (const problem of problems) lists[listOf(problem)].push(problem)
  return lists
}

/** Rows left out, counted by the server. */
export const leftOutCount = ({ counts }: Pick<ImportCheck, 'counts'>): number => IMPORT_KINDS.reduce((n, k) => n + counts[k].problems, 0)

/** A note about a whole sheet. Once the lists are in, bringing a file in again would add the names it corrects a second time. */
export const noteText = (note: ImportProblem, isIn: boolean): string =>
  (isIn && note.code === 'ENCODING_UNSURE'
    ? 'Some names may not have been read correctly. If they look wrong, undo this import, save the file as .xlsx or UTF-8 and bring it in again.'
    : problemText(note, 'unknown'))

export const isUnread = ({ code }: { code: string }): boolean => code === 'ROWS_WITHOUT_MAPPED_DATA'

/** What each sheet's rows that weren't read come to, by sheet, for its card. */
export const unreadBySheet = (problems: readonly ImportProblem[]): Record<string, string> =>
  Object.fromEntries(problems.filter(isUnread).map((p) => [p.sheetId, problemText(p, 'unknown')]))

/** What a sheet's card says about the whole sheet: the server's notes, and what the last check said about its rows. */
export function sheetNotes({ kind, notes = [] }: Pick<ImportSheet, 'kind' | 'notes'>, unread = ''): { text: string; warn: boolean }[] {
  if (kind === 'skip') return []
  const hint = 'If they matter, choose where those columns go.'
  const told = notes.filter((n) => !(unread && isUnread(n))).map((n) => ({ text: isUnread(n) ? `${n.message} ${hint}` : n.message, warn: n.code === 'ENCODING_UNSURE' }))
  return unread ? [...told, { text: `${unread} ${hint}`, warn: false }] : told
}

/** Different rows: one with two problems is one row. */
export const rowsIn = (problems: readonly ImportProblem[]): number => new Set(problems.map((p) => `${p.sheetId} ${p.row}`)).size

/** The server lists this many problems at most. */
export const PROBLEMS_LISTED = 200

interface Listed {
  lists: ReturnType<typeof splitProblems>
  problemCounts: Record<string, number>
  /** Rows left out, as in the table. */
  leftOut: number
  /** Every problem that left a row out is listed; every value left blank is. */
  whole: { leftOut: boolean; withoutValue: boolean }
  /** Rows of a kind left out, or all of them where only that is known. */
  leftOutOf: (kind: ImportKind) => number
}

/**
 * How many there are in each list, past the ones that are sent too. A student
 * with two notes is one (`whoIsWho`), as far as the notes were sent. Two codes
 * can leave a row out or only a value: `atLeast` is that some of them are in
 * neither list, so they can't be told apart.
 */
function totalsOf({ lists, problemCounts, leftOut, whole, leftOutOf }: Listed) {
  const of = (codes: readonly string[]) => codes.reduce((n, code) => n + (problemCounts[code] ?? 0), 0)
  const among = (list: ImportProblem[], codes: readonly string[]) => list.filter((p) => codes.includes(p.code)).length
  let [withoutValue, atLeast] = [of(ONLY_A_VALUE), false]
  for (const { code, kinds } of ROW_OR_VALUE) {
    const listed = among(lists.withoutValue, [code])
    const most = of([code]) - among(lists.leftOut, [code])
    const least = whole.leftOut ? most : Math.max(listed, of([code]) - kinds.reduce((n, kind) => n + leftOutOf(kind), 0))
    withoutValue += whole.withoutValue ? listed : least
    atLeast ||= !whole.withoutValue && least < most
  }
  const unknown = Object.keys(problemCounts).filter((code) => !isProblemCode(code))
  return {
    all: of(Object.keys(problemCounts)),
    leftOut,
    unsure: of(UNSURE),
    whoIsWho: of(WHO_IS_WHO) - lists.whoIsWho.length + rowsIn(lists.whoIsWho),
    people: of(PEOPLE),
    // Each of these can leave out its row too, so only the ones that were sent are counted.
    partly: lists.partly.length,
    withoutValue,
    others: Math.max(lists.others.length, of(unknown) - among(lists.leftOut, unknown)),
    atLeast,
  }
}
export type ProblemTotals = ReturnType<typeof totalsOf>

/** On Check, where the server lists the first 200 of everything, rows left out before what comes in. */
export function problemTotals(check: ImportCheck): ProblemTotals {
  const { problems, problemCounts, counts } = check
  const allListed = Object.values(problemCounts).reduce((n, m) => n + m, 0) <= problems.length
  return totalsOf({
    lists: splitProblems(problems),
    problemCounts,
    leftOut: leftOutCount(check),
    whole: { leftOut: allListed || problems.some((p) => p.rowComesIn), withoutValue: allListed },
    leftOutOf: (kind) => counts[kind].problems,
  })
}

/** On Done: what the import keeps of its check, the first 200 of each of three lists, for 30 days. How many there were stays. */
export function doneProblems(summary: ImportSummary | null) {
  const { leftOut, makeSure = [], withoutValue = [], problemCounts = {} } = summary ?? {}
  const left = leftOut?.problems ?? []
  const lists = splitProblems([...left, ...makeSure, ...withoutValue])
  const rows = leftOut?.rows ?? 0
  const whole = { leftOut: left.length < PROBLEMS_LISTED, withoutValue: withoutValue.length < PROBLEMS_LISTED }
  return { lists, totals: totalsOf({ lists, problemCounts, leftOut: rows, whole, leftOutOf: () => rows }) }
}

export type LookList = 'unsure' | 'whoIsWho' | 'people' | 'partly' | 'withoutValue' | 'others'

/** What to look at before the lists come in though it holds nothing up, a part for each list further down the page. */
export function lookToo(totals: Pick<ProblemTotals, LookList | 'atLeast'>): { list: LookList; text: string }[] {
  const { unsure, whoIsWho, people, partly, withoutValue, others, atLeast } = totals
  const parts: { list: LookList; n: number; text: string }[] = [
    { list: 'unsure', n: unsure, text: `${unsure.toLocaleString('en-CA')} already here but we weren't sure` },
    { list: 'whoIsWho', n: whoIsWho, text: `${kindCount('students', whoIsWho)} to make sure of` },
    { list: 'people', n: people, text: `${kindCount('staff', people)} to make sure of` },
    { list: 'partly', n: partly, text: `${count(partly, 'parent or child', 'parents or children')} to look at` },
    { list: 'withoutValue', n: withoutValue, text: `${atLeast ? 'at least ' : ''}${count(withoutValue, 'value', 'values')} left blank` },
    { list: 'others', n: others, text: count(others, 'other note', 'other notes') },
  ]
  return parts.filter((p) => p.n > 0).map(({ list, text }) => ({ list, text }))
}

/** Of the rows that count as already here, the ones that are and the ones we weren't sure of. */
export function alreadyHere({ counts, problemCounts }: Pick<ImportCheck, 'counts' | 'problemCounts'>, kind: ImportKind): { sure: number; unsure: number } {
  const unsure = kind === 'students' ? problemCounts.ALREADY_HERE_UNSURE ?? 0 : 0
  return { sure: counts[kind].already - unsure, unsure }
}

export interface Advice {
  text: string
  /** It is put right on "What we found": the page shows the way back beside it. */
  goBack: boolean
  /** The sheet, when it is about one of them. */
  sheetId?: string
}

/** By code; "ROLE_NOT_READ title" is that code on a job title. */
const GO_BACK: Record<string, string> = {
  NO_MAPPING_FOR_REQUIRED: 'Choose the missing column.',
  STAFF_LIMIT: 'You can skip the staff list for now, and bring it in later.',
  GRADE_NOT_READ: 'Say which grade each one is.',
  ROLE_NOT_READ: 'Say who is a teacher and who is an administrator.',
  'ROLE_NOT_READ title': 'We read these from the job title. Send that column to Role instead, and you can say who is a teacher and who is an administrator.',
  GENDER_NOT_READ: 'Say what each gender value means.',
}
const NOT_HERE_YET: readonly string[] = ['TEACHER_NOT_FOUND', 'HOMEROOM_NOT_FOUND']
const CHILD_UNKNOWN: readonly string[] = ['CHILD_NOT_FOUND', 'CHILD_SEVERAL', 'CHILD_OTHER_GRADE']
const IN_THE_FILE: readonly string[] = [
  'MISSING_NAME', 'MISSING_GRADE', 'MISSING_EMAIL', 'MISSING_SUBJECT', 'MISSING_TEACHER', 'MISSING_PARENT_EMAIL', 'CHILD_MISSING', 'EMAIL_IS_STUDENTS',
  'BAD_EMAIL', 'BAD_PHONE', 'BAD_DATE', 'EMAIL_OTHER_SCHOOL', 'EMAIL_NOT_ALLOWED', 'EMAIL_HELD_BY_OTHER', 'STUDENT_EMAIL_NOT_ALLOWED',
] satisfies ProblemCode[]
/** The codes that a column sent to the wrong field gives, row after row. */
const WRONG_COLUMN: readonly string[] = ['BAD_EMAIL', 'BAD_PHONE', 'BAD_DATE', 'GRADE_NOT_READ', 'GENDER_NOT_READ', 'ROLE_NOT_READ', 'SECTION_NOT_READ']

/** Columns where so many rows are wrong that the column is likelier than the typing. */
function wrongColumns(problems: readonly ImportProblem[], sheets: readonly ImportSheet[]) {
  return sheets.flatMap((sheet) => sheet.columns.flatMap((column) => {
    const field = column.mappedTo
    if (!field || !isImportKind(sheet.kind)) return []
    const theirs = problems.filter((p) => p.sheetId === sheet.sheetId && p.field === field && WRONG_COLUMN.includes(p.code))
    const enough = Math.max(3, Math.min(sheet.rowCount / 2, PROBLEMS_LISTED / 2))
    if (theirs.length < enough) return []
    const where = sheets.length > 1 ? ` in ${sheetTitle(sheet, sheets)}` : ''
    return [{ theirs, sheetId: sheet.sheetId, text: `Much of “${columnName(column)}”${where} doesn't fit the ${inSentence(fieldLabel(sheet.kind, field))}. Check that it is the right column.` }]
  }))
}

/** How to put these problems right, each piece once: first what is done on the page, then the rest. */
export function problemAdvice(problems: readonly ImportProblem[], sheets: readonly ImportSheet[], rowsComeIn: boolean): Advice[] {
  const columns = wrongColumns(problems, sheets)
  const rest = problems.filter((p) => !columns.some((c) => c.theirs.includes(p)))
  const has = (codes: readonly string[]) => rest.some((p) => codes.includes(p.code))
  const advice: Advice[] = columns.map(({ text, sheetId }) => ({ text, goBack: true, sheetId }))
  const keys = new Set(rest.map((p) => (p.code === 'ROLE_NOT_READ' && p.field === 'title' ? `${p.code} title` : p.code)))
  for (const [key, text] of Object.entries(GO_BACK)) if (keys.has(key)) advice.push({ text, goBack: true })
  if (has(NOT_HERE_YET)) advice.push({ text: 'Each line says why the teacher wasn’t found. Someone who isn’t at your school yet can be brought in with your staff list, or added in Users. Then check again.', goBack: false })
  if (has(['TEACHER_DOES_NOT_TEACH'])) advice.push({ text: 'Turn on “Also teaches” for them in Users. Then check again.', goBack: false })
  if (has(['CLASS_EXISTS_OTHER_TEACHER'])) advice.push({ text: 'A class that is here already is given another teacher in Classes.', goBack: false })
  if (has(CHILD_UNKNOWN)) advice.push({ text: 'Write each child’s name and grade as they are in Students. A child who isn’t at your school yet has to be added first.', goBack: false })
  if (has(['PARENT_TAKEN_OFF'])) advice.push({ text: 'If a parent who was taken off a child belongs there again, add them in Parent Relations.', goBack: false })
  if (has(['ALREADY_AS_OTHER_ROLE', 'PARENT_ACCOUNT_CLOSED'])) advice.push({ text: 'Change their account in Users. Then check again.', goBack: false })
  if (has(IN_THE_FILE)) {
    advice.push({
      text: rowsComeIn
        ? 'Fix a mistake in your file first, or add the value by hand afterwards.'
        : "What is wrong in the file itself has to be fixed there. Bring it in again afterwards: whoever is already here isn't added twice.",
      goBack: false,
    })
  }
  return advice
}

/** Why the lists can't come in, or null when they can. A row with a problem is left out; it doesn't hold up the others. */
export function importBlocker(check: ImportCheck, sheets: readonly ImportSheet[]): string | null {
  // What blocks comes first, so where it isn't one of ours the first problem is it.
  const [newest] = check.ready ? [] : check.problems.filter((p) => p.row === null && !p.rowComesIn && !isProblemCode(p.code))
  const blocking = check.problems.find(isBlocking) ?? newest
  if (blocking) return problemText(blocking, sheets.find((s) => s.sheetId === blocking.sheetId)?.kind ?? 'unknown')
  const total = (what: 'create' | 'already' | 'problems' | 'linked') => IMPORT_KINDS.reduce((n, k) => n + (check.counts[k][what] ?? 0), 0)
  if (!total('create') && !total('linked')) {
    const [here, out] = [total('already'), total('problems')]
    if (!here) return out ? 'None of these rows can come in yet. Look under Left out for what to do.' : 'There are no rows to bring in.'
    const doubts = (check.problemCounts.ALREADY_HERE_UNSURE ?? 0) + (check.problemCounts.ROWS_WITHOUT_MAPPED_DATA ?? 0)
    return out || doubts ? 'Nothing new can come in yet. Look at the rows listed on this page.' : 'Everyone and everything in these lists is already here.'
  }
  return check.ready ? null : 'Something in these lists still needs fixing.'
}

/** The first few lines, and how many more there are. */
function firstFew(lines: string[], rest: (more: number) => string): string[] {
  const NAMED = 5
  return lines.length > NAMED ? [...lines.slice(0, NAMED), rest(lines.length - NAMED)] : lines
}

const columnChanges = ({ changedColumns }: ImportCheck): string[] =>
  firstFew(changedColumns.map((c) => `${c.heading ? `The “${columnName(c)}” column` : columnName(c)} changed.`), (more) => `${count(more, 'more column', 'more columns')} changed.`)

/** Who is new now and wasn't, who no longer is, and whose name, grade or email reads otherwise. Only where all of them were sent. */
function newPeopleChanges(before: NewPerson[], after: NewPerson[], whole: boolean, [one, many]: [string, string]): string[] {
  if (!whole) return []
  const at = ({ sheetId, row }: NewPerson) => `${sheetId} ${row}`
  const title = ({ name, grade, email, children = [] }: NewPerson) => `“${name}” (${grade ? gradeLabel(grade) : [email, ...children].join(', ')})`
  const was = new Map(before.map((p) => [at(p), p]))
  const is = new Set(after.map(at))
  const others = after.flatMap((now) => {
    const old = was.get(at(now))
    return old && title(old) !== title(now) ? [`${title(old)} is now ${title(now)}`] : []
  })
  const named = (label: string, people: NewPerson[]) => (people.length ? [`${label}: ${andList(firstFew(people.map((p) => p.name), (more) => `${more} more`))}`] : [])
  return [
    ...named(`Now a new ${one}`, after.filter((p) => !was.has(at(p)))),
    ...named(`No longer a new ${one}`, before.filter((p) => !is.has(at(p)))),
    ...firstFew(others, (more) => `${more.toLocaleString('en-CA')} more new ${more === 1 ? one : many} read otherwise now`),
  ]
}

/** Classes that go to someone else, or have another grade or name, than the last check said. No number moves with these. */
function classChanges(before: ImportCheck, after: ImportCheck): string[] {
  const pairs = after.classPlan.flatMap((now) => {
    const was = before.classPlan.find((c) => c.sheetId === now.sheetId && c.row === now.row)
    return was ? [{ was, now }] : []
  })
  const title = (cls: ImportClass) => `“${cls.name}” (${gradeLabel(cls.grade)})`
  const renamed = pairs.filter(({ was, now }) => title(was) !== title(now)).map(({ was, now }) => `${title(was)} is now ${title(now)}`)
  const moved = pairs.filter(({ was, now }) => was.teacher.email !== now.teacher.email).map(({ was, now }) => {
    const [to, from] = was.teacher.name === now.teacher.name ? [now.teacher, was.teacher].map((t) => `${t.name} (${t.email})`) : [now.teacher.name, was.teacher.name]
    return `“${now.name}” now goes to ${to}, was ${from}`
  })
  return [
    ...firstFew(renamed, (more) => `${count(more, 'more class has', 'more classes have')} another grade or name now`),
    ...firstFew(moved, (more) => `${count(more, 'more class goes', 'more classes go')} to someone else now`),
  ]
}

/** What a new check says that the one before it didn't: never nothing, since something made the old one stop working. */
export function checkChanges(before: ImportCheck, after: ImportCheck): string[] {
  const changes = columnChanges(after)
  const number = (label: string, was: number, now: number) => { if (was !== now) changes.push(`${label}: ${now.toLocaleString('en-CA')}, was ${was.toLocaleString('en-CA')}`) }
  for (const kind of IMPORT_KINDS) {
    const [many, was, now] = [KIND_WORDS[kind][1], before.counts[kind], after.counts[kind]]
    number(`New ${many}`, was.create, now.create)
    const [here, isHere] = [alreadyHere(before, kind), alreadyHere(after, kind)]
    if (kind === 'parents') number('Parents with an account to link', was.linked ?? 0, now.linked ?? 0)
    number(`${kindLabel(kind)} already here`, here.sure, isHere.sure)
    number(`${kindLabel(kind)} we weren’t sure of`, here.unsure, isHere.unsure)
    number(`${kindLabel(kind)} left out`, was.problems, now.problems)
  }
  const others = (these: ImportAdmin[], those: ImportAdmin[]) => these.filter((a) => !those.some((b) => b.email === a.email)).map((a) => a.name)
  const [added, dropped] = [others(after.admins, before.admins), others(before.admins, after.admins)]
  if (added.length) changes.push(`Now an administrator: ${andList(added)}`)
  if (dropped.length) changes.push(`No longer an administrator: ${andList(dropped)}`)
  const whole = (total: 'newStudentsTotal' | 'newStaffTotal' | 'newParentsTotal', list: 'newStudents' | 'newStaff' | 'newParents') => [before, after].every((c) => c[total] <= c[list].length)
  changes.push(
    ...newPeopleChanges(before.newStudents, after.newStudents, whole('newStudentsTotal', 'newStudents'), KIND_WORDS.students),
    ...newPeopleChanges(before.newStaff, after.newStaff, whole('newStaffTotal', 'newStaff'), KIND_WORDS.staff),
    ...newPeopleChanges(before.newParents, after.newParents, whole('newParentsTotal', 'newParents'), KIND_WORDS.parents),
    ...classChanges(before, after),
  )
  if (after.enrolSummary && after.enrolSummary !== before.enrolSummary) changes.push(after.enrolSummary)
  return changes.length ? changes : ['The numbers are the same. Something behind them changed, in these lists or at your school.']
}

// ── Afterwards ─────────────────────────────────────────────────────────────

const UNDO_MS = 30 * 86_400_000

export const canUndo = ({ status, appliedAt }: Pick<ImportListItem, 'status' | 'appliedAt'>, now: Date): boolean =>
  status === 'applied' && appliedAt !== null && now.getTime() - Date.parse(appliedAt) <= UNDO_MS

const STATES: Record<ImportStatus, { label: string; tone: 'todo' | 'done' | 'quiet' }> = {
  draft: { label: 'Not finished', tone: 'todo' },
  applied: { label: 'Brought in', tone: 'done' },
  undone: { label: 'Undone', tone: 'quiet' },
}
export const importState = (status: ImportStatus) => STATES[status]

const WHEN = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
/** "December 29 at 10:15 a.m." */
export const importTime = (iso: string): string => WHEN.format(new Date(iso))

/** The last thing that happened to an import: "Undone December 29 at 10:15 a.m.". */
export function importWhen({ status, createdAt, appliedAt, undoneAt }: Pick<ImportListItem, 'status' | 'createdAt' | 'appliedAt' | 'undoneAt'>): string {
  if (status === 'undone' && undoneAt) return `Undone ${importTime(undoneAt)}`
  return status === 'applied' && appliedAt ? `Brought in ${importTime(appliedAt)}` : `Started ${importTime(createdAt)}`
}

/** People in one call: about twelve seconds, so a long list is many short calls. */
export const INVITES_AT_ONCE = 20

export interface InvitesSent {
  sent: number
  /** Who still has no invitation. */
  pending: number
  /** Today's limit for a school on trial is reached. */
  full: boolean
}

/**
 * Invites everyone an import made, a few at a time, until all have theirs or
 * something stops it. `onSent` is told after each call.
 */
export async function inviteAll(send: (most: number) => Promise<ImportInvites>, onSent: (so: InvitesSent) => void): Promise<InvitesSent> {
  let sent = 0
  for (;;) {
    const answer = await send(INVITES_AT_ONCE)
    sent += answer.sent
    const so = { sent, pending: answer.left + answer.refused, full: answer.full }
    onSent(so)
    // Whoever was refused comes first again, so going on would only ask for them over and over.
    if (!answer.left || answer.refused || !answer.sent) return so
  }
}

export function invitesLine({ sent, pending, full }: InvitesSent): string {
  if (!sent && !pending) return 'Everyone has their invitation already.'
  const parts = sent ? [`${count(sent, 'invitation', 'invitations')} sent.`] : []
  if (pending) {
    parts.push(full
      ? `Your school has reached today's limit. ${pending === 1 ? 'The last one' : `The other ${pending.toLocaleString('en-CA')}`} can go out tomorrow: come back here and press it again.`
      : `${pending.toLocaleString('en-CA')} didn't go out. Try ${pending === 1 ? 'it' : 'those'} again in a few minutes.`)
  }
  return parts.join(' ')
}

/** While invitations go out: the server waits 0.6 s between two. */
export function invitingLine(n: number): string {
  const seconds = n * 0.6
  const long = seconds < 10 ? 'a few seconds' : seconds < 45 ? 'about half a minute' : seconds < 90 ? 'about a minute' : `about ${Math.round(seconds / 60)} minutes`
  return `Sending ${count(n, 'invite', 'invites')}. This takes ${long}.`
}

// Why undo leaves something alone.
const KEPT: Record<string, string> = {
  HAS_MARKS: 'Has marks',
  HAS_ATTENDANCE: 'Has attendance',
  ENROLMENT_CHANGED: 'Moved to other classes',
  IN_KEPT_CLASS: 'In a class that was kept',
  HAS_SIGNED_IN: 'Has signed in',
  HAS_STUDENTS: 'Has students',
  CHANGED: 'Changed since',
}
const ENTITIES = ['student', 'user', 'class']
/** By kind, then by name. */
export const keptInOrder = (kept: readonly KeptRecord[]): KeptRecord[] =>
  [...kept].sort((a, b) => ENTITIES.indexOf(a.entity) - ENTITIES.indexOf(b.entity) || a.name.localeCompare(b.name, 'en-CA', { numeric: true }))

// The same code means something else on these.
const KEPT_ON: Record<string, string> = { 'user CHANGED': 'Invited or changed since', 'class ENROLMENT_CHANGED': 'Students joined or left' }
export const keptReason = ({ entity, reason }: KeptRecord): string => KEPT_ON[`${entity} ${reason}`] ?? KEPT[reason] ?? KEPT.CHANGED
