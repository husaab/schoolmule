// services/types/listImport.d.ts
// Bringing in a school's own lists (Get started, Admin Panel → Bring in your
// lists): /api/list-import. A batch is the files dropped at one time; each
// sheet in them says what it holds and which field each column goes to.

export type ImportKind = 'students' | 'staff' | 'parents' | 'classes'
export type SheetKind = ImportKind | 'unknown' | 'skip'

export type ImportStatus = 'draft' | 'applied' | 'undone'

/** The fields whose values SchoolMule reads: "Gr. 4" is Grade 4. */
export type ReadField = 'grade' | 'gender' | 'role'

/** Each value as it is in the file, and what it means. Null: we couldn't tell. */
export type ValueMaps = Partial<Record<ReadField, Record<string, string | null>>>

/** How the names in one column are written: "Amina Test" or "Test Amina". */
export type NameOrder = 'first_last' | 'last_first'

export interface ImportColumn {
  /** The column's place in the sheet, from 0. */
  index: number
  /** Null for a column, or a whole list, without one. */
  heading: string | null
  /** What its values look like: 'email', 'phone', 'date', 'number', 'postal_code', 'text'. */
  type: string
  /** Rows with something in this column. */
  filled: number
  /** Different values in it. */
  distinct: number
  mappedTo: string | null
  /** 0 to 1; null when nothing is mapped. */
  confidence: number | null
}

export interface ImportSheet {
  sheetId: string
  fileName: string
  /** Null for a CSV. */
  sheetName: string | null
  kind: SheetKind
  kindSource: 'ai' | 'rules' | 'admin'
  rowCount: number
  /** The row the headings are in, from 1; 0 when the list has none. */
  headerRow?: number
  /** Rows above the headings with something in them, which aren't read. */
  skippedAbove?: number
  columns: ImportColumn[]
  valueMaps: ValueMaps
  /** For the names without a comma; one with a comma says it itself. Null unless one column of a student or staff list holds whole names. */
  nameOrder?: NameOrder | null
  /** The first rows, as they are in the file, a cell for each column. */
  sampleRows: (string | null)[][]
  /** About the whole sheet, to show on its card: text that may have been read wrongly. */
  notes?: { code: string; message: string }[]
  /** The fields this kind takes. The page has its own list (lib/listImport), with the same keys. */
  fields: { field: string; label: string; required: boolean }[]
}

export type ImportCounts = Record<ImportKind, number>

export interface ImportSummary {
  files?: string[]
  /** Rows of each kind in the sheets. */
  rows?: ImportCounts
  /** Records it made, once it has come in. */
  created?: ImportCounts
  /** Parents who had an account, and were linked to their children. */
  linkedParents?: number
  // What the check said, once it has come in: the first 200 of each. The three lists go after 30 days, and aren't in the list of imports.
  /** Rows that didn't come in. */
  leftOut?: { rows: number; problems?: ImportProblem[] }
  /** Came in, with someone or something to look at. */
  makeSure?: ImportProblem[]
  /** Came in without this value. */
  withoutValue?: ImportProblem[]
  /** How many there were of each code, in all. */
  problemCounts?: Record<string, number>
}

/** Someone whose new account can open the whole school. */
export interface ImportAdmin {
  sheetId: string
  row: number
  name: string
  email: string
}

/** A student (with a grade), or a member of staff or a parent (with an email), who isn't here yet. */
export interface NewPerson {
  sheetId: string
  row: number
  name: string
  grade?: string
  email?: string
  /** A parent's children, by name. */
  children?: string[]
  /** A parent who can sign in already, and is only linked to these children. */
  hasAccount?: boolean
}

/** A class that will be made, and who gets it. */
export interface ImportClass {
  sheetId: string
  row: number
  /** With its section, when the lists say one. */
  name: string
  grade: string
  section: string | null
  teacher: { name: string; email: string }
}

export interface ImportListItem {
  batchId: string
  status: ImportStatus
  createdAt: string
  appliedAt: string | null
  undoneAt?: string | null
  summary: ImportSummary | null
}

export interface ImportBatch extends ImportListItem {
  sheets: ImportSheet[]
  /** The year its lists go into. Absent from a server that doesn't say. */
  schoolYear?: { id: string; label: string }
  /** Staff and parents this batch made who have no invitation yet. Absent on a draft. */
  invitesPending?: number
  /** What the undo did, once it is undone. */
  undone?: UndoneResult
}

export interface ImportList {
  enabled: boolean
  batches: ImportListItem[]
}

/** What an admin changed on one sheet, and only that: a column or a value left out stays as it is. */
export interface SheetPatch {
  kind?: SheetKind
  /** Column index → field, or null for "Don't bring in". */
  mapping?: Record<number, string | null>
  valueMaps?: ValueMaps
  headerRow?: number
  nameOrder?: NameOrder
}

export interface CheckCounts {
  /** Rows that become a new record. */
  create: number
  /** Rows for someone or something the school already has, the ones we weren't sure of included. Nothing about them changes. */
  already: number
  /** Rows left out. A row that comes in without a value isn't one. */
  problems: number
  /** Parents who have an account and get linked to their children. */
  linked?: number
}

export interface ImportProblem {
  sheetId: string
  /** The row in the file, as the spreadsheet numbers it. Null for something about the whole sheet, which doesn't have to stop it (BLOCKING_CODES do). */
  row: number | null
  field: string | null
  /** One of PROBLEM_CODES (lib/listImport). */
  code: string
  message: string
  /** What is in the cell, when that helps to say it. */
  value?: string | null
  /** Whom or what the row is about: a student, a member of staff, a subject. Absent when it doesn't say. */
  name?: string
  /** The record comes in and only this value is left out; false: the row is left out. */
  rowComesIn: boolean
}

export interface ImportCheck {
  counts: Record<ImportKind, CheckCounts>
  /** The first 200: what blocks, rows left out, who may be who, then values left out. */
  problems: ImportProblem[]
  /** How many there are of each code, past the first 200 too. A row can have several. */
  problemCounts: Record<string, number>
  /** Nothing blocks. */
  ready: boolean
  /** The first 200 of each of these lists, and how many there are. */
  newStudents: NewPerson[]
  newStudentsTotal: number
  newStaff: NewPerson[]
  newStaffTotal: number
  newParents: NewPerson[]
  newParentsTotal: number
  admins: ImportAdmin[]
  adminsTotal: number
  /** The classes that will be made. */
  classPlan: ImportClass[]
  classPlanTotal: number
  /** Columns that go somewhere else, or are read otherwise, than at the check before this one. Told once. */
  changedColumns: { sheetId: string; index: number; heading: string | null }[]
  /** Who joins which classes, in one or more sentences: the new students, and the ones here already whom a new class takes. */
  enrolSummary: string | null
  /** Stands for everything this check said. Bringing the lists in needs it, and it stops working when any of that changes. */
  checkToken: string
}

export interface ImportApplied {
  counts: Record<ImportKind, { created: number }>
  linkedParents?: number
  invitesPending: number
}

export interface ImportInvites {
  sent: number
  /** Today's limit is reached (`full`), or the email couldn't be sent. They can be tried again. */
  refused: number
  /** Who this call didn't get to. */
  left: number
  full: boolean
}

export interface KeptRecord {
  entity: 'student' | 'user' | 'class'
  name: string
  reason: string
}

export interface UndoneResult {
  removed: ImportCounts
  /** Absent once it is 30 days old. */
  kept?: KeptRecord[]
}

/** "applied": nothing could be taken back, so the import stays and can be undone later. */
export interface ImportUndone extends UndoneResult {
  status: 'undone' | 'applied'
}
