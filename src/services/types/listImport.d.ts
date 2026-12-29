// services/types/listImport.d.ts
// Bringing in a school's own lists (Get started, Admin Panel → Bring in your
// lists): /api/list-import. A batch is the files dropped at one time; each
// sheet in them says what it holds and which field each column goes to.

export type ImportKind = 'students' | 'staff' | 'classes'
export type SheetKind = ImportKind | 'unknown' | 'skip'

export type ImportStatus = 'draft' | 'applied' | 'undone' | 'failed'

/** The fields whose values SchoolMule reads: "Gr. 4" is Grade 4. */
export type ReadField = 'grade' | 'gender' | 'role'

/** Each value as it is in the file, and what it means. Null: we couldn't tell. */
export type ValueMaps = Partial<Record<ReadField, Record<string, string | null>>>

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
  columns: ImportColumn[]
  valueMaps: ValueMaps
  /** The first rows, as they are in the file, a cell for each column. */
  sampleRows: (string | null)[][]
  /** The fields this kind takes. */
  fields: string[]
}

export type ImportCounts = Record<ImportKind, number>

/** Rows of each kind in a draft; records made once it is in. */
export type ImportSummary = Partial<ImportCounts> & { files?: string[] }

export interface ImportListItem {
  batchId: string
  status: ImportStatus
  createdAt: string
  appliedAt: string | null
  summary: ImportSummary | null
}

export interface ImportBatch extends ImportListItem {
  sheets: ImportSheet[]
  /** Staff this batch made who have no invitation yet. Absent from a server that doesn't say. */
  invitesPending?: number
}

export interface ImportList {
  enabled: boolean
  batches: ImportListItem[]
}

/** What an admin changed on one sheet. `mapping` and `valueMaps` are always sent whole. */
export interface SheetPatch {
  kind?: SheetKind
  /** Column index → field, or null for "Don't bring in". */
  mapping?: Record<number, string | null>
  valueMaps?: ValueMaps
  headerRow?: number
}

export interface CheckCounts {
  /** Rows that become a new record. */
  create: number
  /** Rows for someone or something the school already has. */
  already: number
  /** Rows that won't come in. */
  problems: number
}

export interface ImportProblem {
  sheetId: string
  /** The row in the file, as the spreadsheet numbers it. Null for a problem with the whole sheet. */
  row: number | null
  field: string | null
  /** One of PROBLEM_CODES (lib/listImport). */
  code: string
  message: string
  /** What is in the cell, when that helps to say it. */
  value?: string | null
}

export interface ImportCheck {
  counts: Record<ImportKind, CheckCounts>
  /** The first 200. */
  problems: ImportProblem[]
  ready: boolean
}

export interface AppliedCounts {
  created: number
  /** People already at the school whose blanks were filled in. */
  filled?: number
}

export interface ImportApplied {
  counts: Record<ImportKind, AppliedCounts>
  invitesPending: number
}

export interface ImportInvites {
  sent: number
  refused: number
}

export interface KeptRecord {
  entity: string
  name: string
  reason: string
}

export interface ImportUndone {
  removed: Partial<ImportCounts>
  kept: KeptRecord[]
}
