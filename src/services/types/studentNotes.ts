// Notes and incidents about students, as /api/student-notes answers them.

export type NoteKind = 'note' | 'incident'
/** A student's part in an incident. Staff only. */
export type NotePart = 'involved' | 'affected' | 'witness'
/** Who may share with families: nobody, holders of `student_notes`, or whoever wrote it too. */
export type FamilySharing = 'off' | 'office' | 'staff'

/** What one child's family reads, while it is shared with them. */
export interface FamilyText {
  text: string
  sharedAt: string
  sharedBy: string | null
  /** When the words last changed after they were shared. */
  changedAt: string | null
  /** A guardian pressed "Got it" on these words. */
  seenAt: string | null
  seenBy: string | null
}

export interface NoteStudent {
  studentId: string
  name: string
  grade: string | null
  part: NotePart | null
  family: FamilyText | null
}

export interface StudentNote {
  noteId: string
  kind: NoteKind
  typeId: string | null
  /** The kind of incident, by name. */
  type: string | null
  /** YYYY-MM-DD */
  day: string
  /** HH:MM */
  time: string | null
  place: string | null
  body: string
  actionTaken: string | null
  status: 'open' | 'closed' | null
  closedAt: string | null
  closedBy: string | null
  teachersSee: boolean
  author: { userId: string | null; name: string }
  createdAt: string
  updatedAt: string
  students: NoteStudent[]
  /** What this person may do with it: the server decides. */
  canChange: boolean
  canClose: boolean
  canShare: boolean
  canUnshare: boolean
}

export interface IncidentType {
  typeId: string
  label: string
  retired: boolean
  inUse: boolean
}

export interface NoteRosterStudent {
  studentId: string
  name: string
  grade: string | null
}

export interface NotesSetup {
  types: IncidentType[]
  students: NoteRosterStudent[]
  /** Today at the school, YYYY-MM-DD. */
  today: string
  familySharing: FamilySharing
  tellOffice: boolean
  /** Holds `student_notes`: sees, changes and closes all of them. */
  manages: boolean
  canShare: boolean
  canSetUp: boolean
}

/** A record as it is written. */
export interface NoteDraft {
  kind: NoteKind
  typeId: string | null
  day: string
  time: string | null
  place: string | null
  body: string
  actionTaken: string | null
  teachersSee: boolean
  students: { studentId: string; part: NotePart | null }[]
}

export interface NoteFilters {
  kind: string
  status: string
  typeId: string
  grade: string
  from: string
  to: string
  q: string
}

export interface NotePage {
  notes: StudentNote[]
  total: number
  page: number
  pageSize: number
}

/** What the school told a parent about their child. */
export interface SchoolNote {
  noteId: string
  /** The child's row the note is on: an earlier year's, for an older note. */
  rowId: string
  studentId: string
  childName: string
  day: string
  text: string
  from: string | null
  sharedAt: string
  changedAt: string | null
  /** A guardian pressed "Got it" on these words… */
  seenAt: string | null
  /** …and it was this one. */
  seenByMe: boolean
}
