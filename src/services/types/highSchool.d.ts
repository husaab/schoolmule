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

/** When a family sees a final mark and its credit: its report card was emailed, the mark is locked, or never. */
export type FamiliesSee = 'emailed' | 'locked' | 'never'

export interface HighSchoolSettings {
  enabled: boolean
  topGrade: SecondaryGrade | null
  ministrySchoolNumber: string | null
  boardName: string | null
  boardNumber: string | null
  familiesSee: FamiliesSee
  credits: { granted: boolean; requestedAt: string | null; periods: CreditPeriod[] }
}

export interface HighSchoolSettingsInput {
  enabled: boolean
  topGrade: SecondaryGrade
  ministrySchoolNumber: string
  boardName: string
  boardNumber: string
  familiesSee: FamiliesSee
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

/** A Grade 9 to 12 class with no course: it reports no marks. */
export type ClassWithoutCourse = Pick<PeriodClass, 'classId' | 'subject' | 'grade' | 'teacherName'>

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
  /** On a locked sheet: in the class now, but not when it was locked. */
  late: boolean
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

// ── A student's record: credits and diploma progress ──

export type AttemptStatus = 'enrolled' | 'left' | 'withdrawn' | 'void' | 'completed' | 'failed'

/** One course on the record: taken here, at another school, or credits granted as equivalent. */
export interface CourseAttempt {
  attemptId: string
  source: 'class' | 'transfer' | 'equivalent'
  classId: string | null
  code: string | null
  title: string
  grade: SecondaryGrade | null
  courseType: string | null
  subjectArea: string | null
  isMinistry: boolean
  creditValue: number
  creditEarned: number
  online: boolean
  span: CourseSpan | null
  status: AttemptStatus
  startedOn: string | null
  endedOn: string | null
  completedOn: string | null
  mark: number | null
  /** Of credits granted as equivalent: how many are compulsory. */
  compulsoryCredits: number | null
  /** The requirement the office counts it toward; null lets SchoolMule work it out. */
  countsAs: string | null
  substitution: boolean
  /** The requirements it meets by itself; anywhere else it counts only as a substitution. */
  fits: string[]
  otherSchool: string | null
  reason: string | null
  locked: boolean
  /** Every change after it was locked: the mark, what it counts toward, a transcript note. */
  corrections: number
  markCorrected: boolean
  /** Letters the office adds in the transcript's Note column. */
  transcriptNotes: string[]
}

export type RequirementId = 'literacy' | 'financial_literacy' | 'online'

export interface CommunityHours {
  entryId: string
  doneOn: string
  hours: number
  activity: string
  organization: string | null
}

export interface DiplomaProgress {
  rules: { from: number; label: string; compulsory: number } | null
  credits: { needed: number; earned: number; left: number }
  compulsory: {
    needed: number | null
    left: number | null
    /** Compulsory credits granted as equivalent, which fill any requirement. */
    granted: number
    slots: { id: string; label: string; needed: number; earned: number; courses: string[] }[]
  }
  other: { id: 'hours' | RequirementId; label: string; met: boolean; needed?: number; done?: number; how: string | null; metOn: string | null }[]
  substitutions: { used: number; allowed: number }
  /** Courses whose credit is already counted under a better try. */
  repeated: string[]
  ready: boolean
  certificateReady: boolean
  /** Of 600, once there are six Grade 12 credits; 480 makes an Ontario Scholar. */
  scholarTotal: number | null
}

export interface RecordDetails {
  legalLastName: string | null
  legalFirstNames: string | null
  grade9Year: number
  enteredOn: string | null
  leftOn: string | null
  hoursRequired: number
  diplomaOn: string | null
  certificateOn: string | null
  notes: string | null
}

export interface HighSchoolRecord {
  studentId: string
  name: string
  grade: string
  /** False for a school that never could grant Ontario credits: there is no diploma to count toward. */
  grantsCredits: boolean
  record: RecordDetails
  attempts: CourseAttempt[]
  requirements: Partial<Record<RequirementId, { how: string; metOn: string | null; mark: number | null; note: string | null }>>
  hours: CommunityHours[]
  progress: DiplomaProgress
  /** Courses the student left, until the office says what that was. */
  undecided: string[]
  options: { slots: { id: string; label: string }[]; methods: Record<RequirementId, Record<string, string>>; notes: Record<string, string> }
}

// ── What a family sees ──

export type FamilyAttempt = Pick<CourseAttempt,
  'attemptId' | 'source' | 'code' | 'title' | 'grade' | 'status' | 'startedOn' | 'endedOn' | 'completedOn' | 'mark' | 'creditEarned' | 'creditValue' | 'substitution' | 'otherSchool'> & {
  /** Finished, and its report card hasn't been sent: no mark and no credit yet. */
  markToCome: boolean
}
export interface FamilyRecord {
  studentId: string
  name: string
  grade: string
  grantsCredits: boolean
  diplomaOn: string | null
  certificateOn: string | null
  attempts: FamilyAttempt[]
  hours: CommunityHours[]
  progress: DiplomaProgress
}
/** Classes missed in one course, from its own roll. */
export interface CourseAttendance {
  classId: string
  code: string | null
  title: string
  missed: number
  late: number
  total: number
}

// ── Transcripts ──

export interface TranscriptRow {
  year: string
  month: string
  level: string
  title: string
  code: string
  mark: string
  /** 1.00, 0 (failed), R (repeated) or W (withdrawn). */
  credit: string
  compulsory: string
  note: string
}
export interface TranscriptContents {
  version: number
  /** Only on one that was issued. */
  issuedOn?: string
  student: { lastName: string; givenNames: string; oen: string; birthDate: string | null; enteredOn: string | null }
  school: { name: string; number: string; boardName: string; boardNumber: string; principal: string }
  rows: TranscriptRow[]
  totals: { credits: string; compulsory: string }
  boxes: Record<RequirementId | 'hours', { met: boolean; na: boolean }>
  diploma: { name: string; on: string } | null
}
/** Another record that may be the same student's. */
export interface LookalikeRecord {
  recordId: string
  studentId: string
  name: string
  grade: string | null
  birthDate: string | null
  year: string | null
  courses: number
}
export interface TranscriptProblem {
  code: string
  message: string
  others?: LookalikeRecord[]
}
export interface TranscriptIssue {
  issueId: string
  issuedTo: string
  reason: string | null
  issuedOn: string
  issuedBy: string | null
  /** It still says what the record says today. */
  current: boolean
}
export interface Transcript {
  mayIssue: boolean
  why: string | null
  contents: TranscriptContents
  /** Sent back when issuing, so what is issued is what was looked at. */
  stamp: string
  problems: TranscriptProblem[]
  /** Finished courses whose final marks aren't locked. */
  waiting: string[]
  issues: TranscriptIssue[]
}

export interface PriorCreditInput {
  source: 'transfer' | 'equivalent'
  code?: string
  title?: string
  grade?: string
  mark?: number
  credits?: number
  compulsoryCredits?: number
  completedOn: string
  otherSchool?: string
  online?: boolean
}
export interface HoursInput { doneOn: string; hours: number; activity: string; organization: string }

export interface RecordCorrection {
  before: Record<string, unknown>
  after: Record<string, unknown>
  reason: string
  changedAt: string
  changedBy: string | null
}

/** A term of the other grades that still holds high school classes or reporting periods. */
export interface LeftBehindTerm {
  termId: string
  name: string
  classes: number
  periods: number
}
