// src/services/types/nextTerm.d.ts
// "Prepare next term": what a term is missing compared with the one before it.

export interface NextTermInfo {
  termId: string
  name: string
  /** YYYY-MM-DD */
  startDate: string
  endDate: string
  isActive: boolean
}

interface NextTermClass {
  classId: string
  grade: string
  subject: string
  /** What tells this class from another section of the same subject; null when there is only one. */
  section: string | null
}

export interface NextTermNewClass extends NextTermClass {
  teacherName: string
  studentCount: number
  hasAssessments: boolean
}

export interface NextTermStudentPlace extends NextTermClass {
  studentId: string
  studentName: string
}

export interface NextTermExtraStudent extends NextTermStudentPlace {
  /** They have marks or work in the later term's class, so they can't be taken out here. */
  hasMarks: boolean
}

export interface NextTermCoTeacher extends NextTermClass {
  teacherId: string
  teacherName: string
}

export interface NextTermTeacherChange extends NextTermClass {
  from: { teacherId: string | null; name: string }
  current: { teacherId: string | null; name: string }
}

export interface NextTermOnlyClass extends NextTermClass {
  teacherName: string
  studentCount: number
  /** The earlier term's class is archived, rather than missing. */
  archivedBefore: boolean
}

export interface NextTermPlan {
  fromCount: number
  toCount: number
  grades: string[]
  /** classId is the earlier term's class; everywhere else it is the later term's. */
  newClasses: NextTermNewClass[]
  studentsToAdd: NextTermStudentPlace[]
  coTeachersToAdd: NextTermCoTeacher[]
  teacherChanges: NextTermTeacherChange[]
  extraStudents: NextTermExtraStudent[]
  /** In another section of the same subject than before; left there. The class is the one they are in now. */
  movedStudents: NextTermStudentPlace[]
  onlyInNext: NextTermOnlyClass[]
  emptyGradebooks: NextTermClass[]
}

export type NextTermReason = 'no_active_term' | 'no_next_term' | 'first_term'

export interface NextTermPreview {
  from: NextTermInfo | null
  to: NextTermInfo | null
  /** Why there is nothing to compare; null when `plan` is there. */
  reason: NextTermReason | null
  plan: NextTermPlan | null
}

export interface NextTermApplyRequest {
  fromTermId: string
  toTermId: string
  newClassIds: string[]
  students: { classId: string; studentId: string }[]
  coTeachers: { classId: string; teacherId: string }[]
  teacherClassIds: string[]
  removals: { classId: string; studentId: string }[]
  copyAssessments: boolean
}

export interface NextTermResult {
  classesCreated: number
  studentsAdded: number
  placesAdded: number
  studentsRemoved: number
  coTeachersAdded: number
  teachersChanged: number
  assessmentsCopied: number
  gradebooksFilled: number
}
