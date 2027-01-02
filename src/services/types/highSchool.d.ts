// High school grades (9 to 12): what the session and School Settings know.

export type SecondaryGrade = '9' | '10' | '11' | '12'

/** In the session, for a school that switched high school on. */
export interface SessionHighSchool {
  topGrade: SecondaryGrade
  /** SchoolMule confirmed that it can grant Ontario credits today. */
  credits: boolean
}

export interface CreditPeriod {
  grantedOn: string
  endedOn: string | null
}

export interface HighSchoolSettings {
  enabled: boolean
  topGrade: SecondaryGrade | null
  ministrySchoolNumber: string | null
  boardName: string | null
  boardNumber: string | null
  credits: { granted: boolean; requestedAt: string | null; periods: CreditPeriod[] }
}

export interface HighSchoolSettingsInput {
  enabled: boolean
  topGrade: SecondaryGrade
  ministrySchoolNumber: string
  boardName: string
  boardNumber: string
}

/** Observe → Schools. Null there for a school that never touched the switch. */
export interface ObserveHighSchool {
  enabled: boolean
  topGrade: SecondaryGrade | null
  ministrySchoolNumber: string | null
  boardName: string | null
  creditRequestedAt: string | null
  periods: (CreditPeriod & { authorityId: string; note: string | null; confirmedAt: string })[]
}

/** The parts a course's mark is made of, each a percent; together 100. */
export type CoursePart = 'classwork' | 'exam' | 'task' | 'literacy' | 'attendance'
export type CourseRecipe = Record<CoursePart, number>

/** A course as its class carries it; null on every class that isn't of a high school course. */
export interface ClassCourse {
  courseId: string
  code: string
  title: string
  creditValue: number
  span: CourseSpan
}
export type CourseSpan = 'semester' | 'full_year'

export interface Course {
  courseId: string
  code: string
  title: string
  grade: SecondaryGrade
  /** "Academic", "University preparation". Null for a school's own course. */
  typeLabel: string | null
  subjectArea: string
  subjectLabel: string
  /** A Ministry code: the only courses that earn Ontario credits. */
  isMinistry: boolean
  creditValue: number
  hours: number | null
  online: boolean
  recipe: CourseRecipe
  archived: boolean
  /** This school year's classes of it. */
  classes: number
  /** A class has used it: its code and grade are fixed, and it can't be deleted. */
  taken: boolean
  /** Its mark is made up as the Ministry says. Null for a school's own course. */
  ministryRecipe: boolean | null
}

export interface CourseList {
  courses: Course[]
  subjects: { id: string; label: string }[]
  /** How a mark is usually made up in each grade. */
  recipes: Record<SecondaryGrade, CourseRecipe>
}

/** A course in the Ministry's list. */
export interface MinistryCourse {
  code: string
  title: string
  grade: SecondaryGrade | null
  typeLabel: string | null
  subjectArea: string
  subjectLabel: string
  creditValue: number
  hours: number | null
  recipe: CourseRecipe
  /** Already in the school's own list. */
  added: boolean
}

export interface CourseInput {
  code: string
  title: string
  grade: SecondaryGrade
  subjectArea: string
  creditValue: number
  hours: number | null
  online: boolean
  recipe: CourseRecipe
}

// ── Reporting periods and marks ──

/** What a period is for a course: not reported, a report along the way, or the final mark that gives the credit. */
export type PeriodRole = 'none' | 'interim' | 'final'

export interface ReportingPeriodInput {
  name: string
  termId: string
  startsOn: string
  endsOn: string
  /** The day report cards go home. */
  issuedOn: string
  semesterRole: PeriodRole
  fullYearRole: PeriodRole
}
export interface ReportingPeriod extends ReportingPeriodInput {
  periodId: string
  termName: string
  /** Classes whose marks were opened in it, and those that are locked. */
  sheets: number
  locked: number
}

export type MarkSheetStatus = 'open' | 'submitted' | 'locked'
export type LearningSkill = 'responsibility' | 'organization' | 'independentWork' | 'collaboration' | 'initiative' | 'selfRegulation'
export type SkillLevel = 'E' | 'G' | 'S' | 'N'

/** A class in a reporting period's list. */
export interface PeriodClass {
  classId: string
  code: string
  title: string
  subject: string
  grade: SecondaryGrade
  teacherName: string
  span: CourseSpan
  role: PeriodRole
  students: number
  status: MarkSheetStatus
  submittedAt: string | null
  lockedAt: string | null
  returnedNote: string | null
}

export interface MarkSheetStudent {
  attemptId: string
  studentId: string
  name: string
  grade: string
  resultId: string | null
  /** What the gradebook says, and the mark to report: the same until the teacher types one. */
  calculated: number | null
  mark: number | null
  typed: boolean
  /** 'I': not enough evidence for a mark. */
  markCode: 'I' | null
  skills: Record<LearningSkill, SkillLevel | null>
  comment: string
  esl: boolean
  iep: boolean
  /** Parts of the mark with nothing in them. */
  waitingFor: string[]
  attendance: { missed: number; total: number; late: number }
}

export interface MarkSheet {
  class: { classId: string; subject: string; grade: SecondaryGrade; teacherName: string; code: string; title: string; isMinistry: boolean; creditValue: number; span: CourseSpan }
  period: { periodId: string; name: string; startsOn: string; endsOn: string; issuedOn: string; role: PeriodRole }
  status: MarkSheetStatus
  submittedAt: string | null
  returnedAt: string | null
  /** The office's words when it sent the marks back. */
  returnedNote: string | null
  lockedAt: string | null
  median: number | null
  students: MarkSheetStudent[]
  /** What is missing before they can be submitted or locked. */
  problems: { attemptId: string; name: string; message: string }[]
}

/** One student's marks as sent. A mark of null follows the gradebook. */
export interface MarkEntryInput {
  attemptId: string
  mark?: number | null
  markCode?: 'I'
  skills?: Partial<Record<LearningSkill, SkillLevel | null>>
  comment?: string
  esl?: boolean
  iep?: boolean
}
