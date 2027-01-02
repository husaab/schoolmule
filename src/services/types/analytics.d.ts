// src/services/types/analytics.d.ts
//
// Types for the teacher analytics feature. These mirror the response
// shapes of the Express /api/analytics/* endpoints exactly.

/**
 * Which grade engine computed the numbers. Since the non-zero grading change
 * there is exactly one: 'graded_only' (blank = not yet graded and carries no
 * weight, missing = 0, excused never counts). The legacy values are kept so
 * older payloads still type-check; the API ignores `?engine=` now.
 */
export type GradeEngine = 'graded_only' | 'null_skip' | 'null_zero'

/**
 * Resolved state of one student × assessment cell.
 * - blank: no score and not flagged — "not yet graded", carries no weight
 * - graded: has a score
 * - missing: teacher flagged it missing — counts as 0
 * - excused: never counts (formerly "excluded")
 */
export type AssessmentCellStatus = 'blank' | 'graded' | 'missing' | 'excused'

/**
 * How much of a student's work the grade is based on. `assessed` is the
 * number of leaf assessments that count (graded + missing); `total` is every
 * leaf assessment in the class. Mirrors the backend gradeEngine coverage.
 */
export interface GradeCoverage {
  assessed: number
  graded: number
  missing: number
  excused: number
  blank: number
  total: number
  countedWeight: number
  totalWeight: number
}

export type AnalyticsViewLevel = 'school' | 'grade' | 'subject' | 'class' | 'student'

/** Descriptive summary returned by the backend's statsUtils.summarize(). */
export interface SummaryStats {
  count: number
  avg: number
  median: number
  min: number
  max: number
  stdDev: number
  q1: number
  q3: number
}

export interface HistogramBucket {
  bucket: string // "70-79"
  min: number
  max: number
  count: number
}

export interface AnalyticsTerm {
  term_id: string
  name: string
  start_date: string
  end_date: string
  is_active: boolean
  academic_year: string
}

// ── Overview ────────────────────────────────────────────────────────

export interface GradeStudentRow {
  studentId: string
  studentName: string
  overallAvg: number | null
  /** Cells the teacher flagged missing (counted as 0). Blank cells are not in here. */
  missingCount: number
  /** Blank cells — not yet graded, carry no weight. */
  notYetGradedCount?: number
  classCount: number
  /** Summed across the student's classes, when the API provides it. */
  coverage?: GradeCoverage
}

export interface GradeLevelStats {
  grade: string
  studentCount: number
  stats: SummaryStats | null
  histogram: HistogramBucket[]
  students: GradeStudentRow[]
}

export interface SubjectClassRow {
  classId: string
  grade: string
  teacherName: string
  studentCount: number
  classAvg: number | null
  classMedian: number | null
  /** Staff only: the class average with everyone in it, and how many are left out of its statistics. */
  classAvgAll?: number | null
  leftOutCount?: number
  termId: string
}

// ── Cross-term comparison (subject + grade across all terms) ────────

export interface TermComparisonTerm {
  termId: string
  termName: string
  teacherName: string
  studentCount: number
  stats: SummaryStats | null
}

export interface TermComparisonStudent {
  studentId: string
  studentName: string
  byTerm: Record<string, number | null>
  delta: number | null
}

export interface TermComparisonData {
  subject: string
  grade: string
  engine: GradeEngine
  terms: TermComparisonTerm[]
  students: TermComparisonStudent[]
  combined: {
    avg: number | null
    median: number | null
    classCount: number
    studentCount: number
  }
}

export interface TermComparisonResponse {
  status: string
  data: TermComparisonData
}

export interface SubjectStats {
  subject: string
  classCount: number
  stats: SummaryStats | null
  histogram: HistogramBucket[]
  classes: SubjectClassRow[]
}

export interface TermDiffRow {
  grade?: string
  subject?: string
  currentAvg: number | null
  previousAvg: number | null
  avgDiff: number | null
}

export interface OverviewData {
  termId: string
  engine: GradeEngine
  terms: AnalyticsTerm[]
  school: {
    stats: SummaryStats | null
    histogram: HistogramBucket[]
    totalStudents: number
    totalClasses: number
  }
  byGrade: GradeLevelStats[]
  bySubject: SubjectStats[]
  compareTermId?: string
  termDiff?: {
    /** Whole-school delta, exact (over every student), not averaged from grade rows. */
    school?: { currentAvg: number | null; previousAvg: number | null; avgDiff: number | null }
    byGrade: TermDiffRow[]
    bySubject: TermDiffRow[]
  }
}

export interface OverviewResponse {
  status: string
  data: OverviewData
}

// ── Class detail ────────────────────────────────────────────────────

export interface AssessmentScoreCell {
  assessmentId: string
  name: string
  date?: string | null
  score: number | null
  maxScore: number | null
  weightPoints?: number | null
  /** On a high school course's category: its weight is a percent of the mark (lib/assessmentGroups worthWords). */
  coursePart?: string
  /** Kept for older callers: always `status === 'excused'`. */
  isExcluded: boolean
  /** Resolved cell state — the only thing the UI should branch on. */
  status: AssessmentCellStatus
  isParent: boolean
  parentAssessmentId: string | null
  /** A real mark on a different version of the assessment. */
  modified?: boolean
  modifiedLabel?: string | null
}

export interface ClassStudentRow {
  studentId: string
  studentName: string
  finalPct: number | null
  /** Null when not ranked: no grade yet, or left out of the class's statistics. */
  rank: number | null
  percentileInClass: number | null
  /** Left out of the class's statistics (their own grade is unchanged). */
  leftOut?: boolean
  /** Columns whose class average leaves this student out. */
  leftOutAssessmentIds?: string[]
  /** Cells the teacher flagged missing (counted as 0). */
  missingCount: number
  /** Blank cells — not yet graded, carry no weight. */
  notYetGradedCount?: number
  /** Excused cells (never counted). Name kept for older callers. */
  excludedCount: number
  coverage: GradeCoverage
  assessmentScores: AssessmentScoreCell[]
}

export interface AssessmentStatsRow {
  assessmentId: string
  name: string
  date: string | null
  weightPoints: number | null
  isParent: boolean
  completionRate: number // 0-1
  stats: SummaryStats | null
  histogram: HistogramBucket[]
  /** The average with everyone in it, and how many are left out of this one. */
  avgAll?: number | null
  leftOutCount?: number
  /** Modified marks kept out of this average. */
  modifiedCount?: number
  isAnomalous: boolean
}

export interface TrendPoint {
  assessmentId: string
  name: string
  date: string
  classAvgPct: number
}

export interface ClassData {
  classId: string
  subject: string
  grade: string
  teacherName: string
  termId: string
  engine: GradeEngine
  summary: {
    stats: SummaryStats | null
    histogram: HistogramBucket[]
    /** With everyone in it, beside the counted figures above. */
    avgAll?: number | null
    medianAll?: number | null
    leftOutCount?: number
  }
  students: ClassStudentRow[]
  assessments: AssessmentStatsRow[]
  trend: TrendPoint[]
}

export interface ClassResponse {
  status: string
  data: ClassData
}

// ── Student detail ──────────────────────────────────────────────────

export interface StudentClassBreakdown {
  classId: string
  subject: string
  teacherName: string
  finalPct: number | null
  classAvg: number | null
  /** The class average with everyone in it (staff surfaces). */
  classAvgAll?: number | null
  /** Null when not ranked (left out of the class's statistics, or no grade yet). */
  percentileInClass: number | null
  /** Left out of this class's statistics. */
  leftOut?: boolean
  /** Cells the teacher flagged missing (counted as 0). */
  missingCount: number
  /** Blank cells — not yet graded, carry no weight. */
  notYetGradedCount?: number
  /** Excused cells (never counted). Name kept for older callers. */
  excludedCount: number
  coverage: GradeCoverage
  assessmentScores: AssessmentScoreCell[]
}

export interface MissingWorkItem {
  classId: string
  subject: string
  assessmentId: string
  assessmentName: string
  assessmentDate: string | null
  weightPoints: number | null
}

export interface StudentData {
  studentId: string
  studentName: string
  gradeLevel: string
  termId: string
  engine: GradeEngine
  attendance: { presentDays: number; totalDays: number; pct: number | null } | null
  overall: {
    avg: number | null
    classCount: number
    percentileInGrade: number | null
    /** Flagged-missing cells across every class. */
    missingCount: number
    /** Blank (not yet graded) cells across every class. */
    notYetGradedCount?: number
  }
  classes: StudentClassBreakdown[]
  /** Only items the teacher flagged missing — never blank cells. */
  missingWork: MissingWorkItem[]
  termTrajectory?: {
    currentTermId: string
    currentAvg: number | null
    compareTermId: string
    compareAvg: number | null
    diff: number | null
  }
}

export interface StudentResponse {
  status: string
  data: StudentData
}

// ── AI snapshot ─────────────────────────────────────────────────────

export interface SnapshotStudent {
  studentId: string
  studentName: string
  gradeLevel: string
  overallAvg: number | null
  attendancePct: number | null
  /** Flagged-missing cells (counted as 0). */
  missingCount: number
  /** Blank (not yet graded) cells. */
  notYetGradedCount?: number
  lowestSubject: string | null
  lowestPct: number | null
  classCount: number
  /** Summed across the student's classes, when the API provides it. */
  coverage?: GradeCoverage
}

export interface SnapshotData {
  termId: string
  engine: GradeEngine
  students: SnapshotStudent[]
}

export interface SnapshotResponse {
  status: string
  data: SnapshotData
}

// ── Classes health (dashboard) ──────────────────────────────────────

export interface ClassHealthRow {
  classId: string
  subject: string
  grade: string
  teacherName: string
  termId: string
  studentCount: number
  classAvg: number | null
  classMedian: number | null
  /** The class average with everyone in it, and how many are left out of its statistics. */
  classAvgAll?: number | null
  leftOutCount?: number
  /** Sum of every student's flagged-missing assessments in this class. */
  missingCount: number
  /** Coverage summed over the class's students, when the API provides it. */
  coverage?: GradeCoverage
  studentIds: string[]
  /** Gradable (leaf) assessments. */
  assessmentCount: number
  /** Leaf assessments nobody has a score for yet. */
  ungradedAssessments: number
  /** Leaf assessments with scores that parents cannot see yet. */
  unpublishedGraded: number
  lastGradedDate: string | null
}

export interface ClassesHealthData {
  termId: string
  engine: GradeEngine
  /** 'mine' for teachers (server-scoped to their classes), 'school' for admins. */
  scope: 'school' | 'mine'
  classes: ClassHealthRow[]
}

export interface ClassesHealthResponse {
  status: string
  data: ClassesHealthData
}

// ── AI / chat ───────────────────────────────────────────────────────

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface AtRiskResult {
  score: number
  flags: string[]
  tier: 'high' | 'moderate' | 'low'
}
