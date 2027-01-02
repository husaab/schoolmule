// src/components/reports/reportDocs.ts
// What differs between the rosters (progress reports, report cards, and the
// report cards of Grades 9 to 12, which go by reporting period): their words
// and the API calls behind them. Everything else, the roster, its dialogs and
// filters, is shared and reads it from here.
// Generating goes through report generation runs (`type`,
// src/hooks/useReportGenerationRuns.ts).

import {
  deleteBulkProgressReports,
  deleteProgressReport,
  getProgressReportsByTermAndSchool,
  getSignedProgressReportUrl,
} from '@/services/progressReportService'
import {
  deleteBulkReportCards,
  deleteReportCard,
  getGeneratedReportCards,
  getReportCardCommentsStatus,
  getSignedReportCardUrl,
} from '@/services/reportCardService'
import { getReportCardReadiness, getReportingPeriods } from '@/services/highSchoolService'
import { getTermsBySchool } from '@/services/termService'
import { currentPeriod } from '@/lib/courseMarks'
import { isSecondaryGrade } from '@/lib/grades'
import { COMMENTS_IN, MARKS_LOCKED, localDateISO, type CommentsStatus, type RawReport, type ReadinessWords } from '@/lib/reportRoster'
import { termsForGrade } from '@/lib/terms'

export type ReportType = 'progress_report' | 'report_card'

/** A term, or a reporting period: a report is kept under its name. */
export interface ReportPeriod {
  id: string
  name: string
  isActive: boolean
}

export interface ReportDoc {
  type: ReportType
  /** Whose reports these are. */
  hasGrade: (grade: string) => boolean
  /** "term" */
  periodNoun: string
  periods: (school: string) => Promise<ReportPeriod[]>
  /** Where the periods are made, for a year that has none yet. */
  noPeriods?: { text: string; href: string; label: string }
  /** "progress report" */
  noun: string
  /** "progress reports" */
  nouns: string
  /** The page heading: "Progress reports" */
  title: string
  /** The page's line before a term is picked. */
  blurb: string
  /** Under the Generate missing list: what a report prints. `term` is the chosen term. */
  printsNote: (term: string) => string
  /** The bulk email's default subject names the documents like this. */
  emailSubject: string
  /** Fallback PDF and ZIP names: "progress-report.pdf", "progress-reports-Term_1.zip". */
  fileStem: string
  /** What deleting a report leaves in place. */
  keeps: string
  /** The page sits under Reports (a Back link) or stands alone in the sidebar. */
  back?: { href: string; label: string }
  /** JK and SK progress reports print a report date; the page asks for it. */
  reportDate: boolean
  list: (term: string, school: string) => Promise<RawReport[]>
  signedUrl: (filePath: string) => Promise<string | null>
  remove: (filePath: string) => Promise<unknown>
  removeMany: (filePaths: string[]) => Promise<{ status: string }>
  /** Who is ready: whose teacher comments are in, or whose marks are locked. */
  readiness?: { load: (period: ReportPeriod) => Promise<CommentsStatus[]>; words: ReadinessWords }
}

const elementary = {
  hasGrade: (grade: string) => !isSecondaryGrade(grade),
  periodNoun: 'term',
  periods: async (school: string): Promise<ReportPeriod[]> => {
    const res = await getTermsBySchool(school)
    if (res.status !== 'success') return []
    // A high school's own terms have no elementary students in them.
    return termsForGrade(res.data).map((t) => ({ id: t.termId, name: t.name, isActive: t.isActive }))
  },
}

export const PROGRESS_REPORTS: ReportDoc = {
  ...elementary,
  type: 'progress_report',
  noun: 'progress report',
  nouns: 'progress reports',
  title: 'Progress reports',
  blurb: 'Core standards, work habits and behaviour for every student, emailed to each family.',
  printsNote: (term) => `Each report prints the ratings and comments teachers have entered for ${term} so far.`,
  emailSubject: 'Progress Reports',
  fileStem: 'progress-report',
  keeps: 'the saved feedback',
  back: { href: '/reports', label: 'Reports' },
  reportDate: true,
  list: async (term, school) => {
    const res = await getProgressReportsByTermAndSchool(term, school)
    return res.status === 'success' ? (res.data as unknown as RawReport[]) : []
  },
  signedUrl: getSignedProgressReportUrl,
  remove: deleteProgressReport,
  removeMany: deleteBulkProgressReports,
}

export const REPORT_CARDS: ReportDoc = {
  ...elementary,
  type: 'report_card',
  noun: 'report card',
  nouns: 'report cards',
  title: 'Report cards',
  blurb: "Every student's term marks and their teachers' comments, emailed to each family.",
  printsNote: (term) => `Each report card prints the marks and teacher comments in for ${term} when you generate it.`,
  emailSubject: 'Report Cards',
  fileStem: 'report-card',
  keeps: 'grades and teacher comments',
  reportDate: false,
  list: async (term, school) => {
    const res = await getGeneratedReportCards(term, school)
    return res.status === 'success' ? (res.data as RawReport[]) : []
  },
  signedUrl: getSignedReportCardUrl,
  remove: deleteReportCard,
  removeMany: deleteBulkReportCards,
  readiness: {
    load: async (term) => {
      const res = await getReportCardCommentsStatus(term.name)
      return res.status === 'success' ? res.data : []
    },
    words: COMMENTS_IN,
  },
}

/** Grades 9 to 12: a report card for each reporting period, from the marks the office locked. */
export const HIGH_SCHOOL_REPORT_CARDS: ReportDoc = {
  ...REPORT_CARDS,
  hasGrade: isSecondaryGrade,
  periodNoun: 'reporting period',
  periods: async () => {
    const periods = await getReportingPeriods()
    const now = currentPeriod(periods, localDateISO())
    return periods.map((p) => ({ id: p.periodId, name: p.name, isActive: p === now }))
  },
  noPeriods: {
    text: 'Grades 9 to 12 get a report card for each reporting period, and this year has none yet.',
    href: '/admin-panel/course-marks',
    label: 'Set them up in Course marks',
  },
  blurb: "Every student's locked course marks, with their credits and diploma progress, emailed to each family.",
  printsNote: (term) => `Each report card prints the marks the office has locked for ${term}.`,
  keeps: 'marks and comments',
  readiness: { load: (period) => getReportCardReadiness(period.id), words: MARKS_LOCKED },
}
