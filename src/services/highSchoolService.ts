// services/highSchoolService.ts
// Grades 9 to 12 (/api/high-school): the school's own switch and asking
// SchoolMule to confirm its Ontario credits, its courses, each reporting
// period's marks, and each student's credits and diploma progress.

import apiClient, { ApiError, handleSessionFailure, isApiError } from './apiClient'
import { refusalText } from '@/lib/readOnly'
import type { CommentsStatus } from '@/lib/reportRoster'
import type {
  ClassWithoutCourse, Course, CourseInput, CourseList, HighSchoolRecord, HighSchoolSettings, HighSchoolSettingsInput, HoursInput, LeftBehindTerm, MarkEntryInput, MarkSheet, MinistryCourse, PeriodClass,
  PriorCreditInput, RecordCorrection, RecordDetails, ReportingPeriod, ReportingPeriodInput, RequirementId, Transcript, TranscriptIssue,
} from './types/highSchool'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/high-school'

export const getHighSchoolSettings = async () => (await apiClient<Envelope<HighSchoolSettings>>(`${base}/settings`)).data

/** 409 GRADES_IN_USE when this year has students or classes above the new highest grade. */
export const saveHighSchoolSettings = async (body: HighSchoolSettingsInput) =>
  (await apiClient<Envelope<HighSchoolSettings>>(`${base}/settings`, { method: 'PUT', body, expected: [400, 409] })).data

export const requestCreditAuthority = async () =>
  (await apiClient<Envelope<HighSchoolSettings>>(`${base}/credit-request`, { method: 'POST', expected: [400, 409] })).data

// ── Terms of its own (lib/terms.ts) ──

/** The school's other terms that still hold high school classes or reporting periods. */
export const getLeftBehindTerms = async () => (await apiClient<Envelope<{ terms: LeftBehindTerm[] }>>(`${base}/terms/left-behind`)).data.terms

/** Moves them, marks and all, to one of the high school's own terms. */
export const moveHighSchoolTerm = async (fromTermId: string, toTermId: string) =>
  (await apiClient<Envelope<{ classes: number; periods: number; from: string; to: string }>>(`${base}/terms/move-over`, { method: 'POST', body: { fromTermId, toTermId }, expected: [400, 409] })).data

// ── Courses ──

export const getCourses = async () => (await apiClient<Envelope<CourseList>>(`${base}/courses`)).data

/** The Ministry's own list. `allowed` is false while the school can't grant credits. */
export const searchMinistryCourses = async (q: string, grade: string, signal?: AbortSignal) =>
  (await apiClient<Envelope<{ allowed: boolean; courses: MinistryCourse[] }>>(`${base}/courses/catalogue?${new URLSearchParams({ q, grade })}`, { signal })).data

const refusals = [400, 403, 409]
export const createCourse = async (body: CourseInput) =>
  (await apiClient<Envelope<Course>>(`${base}/courses`, { method: 'POST', body, expected: refusals })).data

/** 409 CONFIRM_RECIPE when a new make-up would change marks already in: ask, then send `confirmed`. */
export const updateCourse = async (courseId: string, body: Partial<CourseInput> & { confirmed?: boolean }) =>
  (await apiClient<Envelope<Course & { classesChanged: number }>>(`${base}/courses/${courseId}`, { method: 'PATCH', body, expected: refusals })).data

export const archiveCourse = async (courseId: string, archived: boolean) =>
  (await apiClient<Envelope<Course>>(`${base}/courses/${courseId}/archived`, { method: 'PUT', body: { archived } })).data

export const deleteCourse = async (courseId: string) => {
  await apiClient(`${base}/courses/${courseId}`, { method: 'DELETE', expected: refusals })
}

// ── Reporting periods ──

export const getReportingPeriods = async () => (await apiClient<Envelope<{ periods: ReportingPeriod[] }>>(`${base}/reporting-periods`)).data.periods

export const createReportingPeriod = async (body: ReportingPeriodInput) =>
  (await apiClient<Envelope<ReportingPeriod>>(`${base}/reporting-periods`, { method: 'POST', body, expected: refusals })).data

/** A midterm and a final for each of the year's terms, when it has no periods yet. */
export const makeReportingPeriods = async () =>
  (await apiClient<Envelope<{ periods: ReportingPeriod[] }>>(`${base}/reporting-periods/from-terms`, { method: 'POST', expected: refusals })).data.periods

export const updateReportingPeriod = async (periodId: string, body: Partial<ReportingPeriodInput>) =>
  (await apiClient<Envelope<ReportingPeriod>>(`${base}/reporting-periods/${periodId}`, { method: 'PATCH', body, expected: refusals })).data

export const deleteReportingPeriod = async (periodId: string) => {
  await apiClient(`${base}/reporting-periods/${periodId}`, { method: 'DELETE', expected: refusals })
}

/** Every class it reports on, and its term's classes with no course: all of them for the office, a teacher's own for a teacher. */
export const getPeriodClasses = async (periodId: string) =>
  (await apiClient<Envelope<{ period: ReportingPeriod; classes: PeriodClass[]; withoutCourse: ClassWithoutCourse[] }>>(`${base}/reporting-periods/${periodId}/classes`)).data

/** For the Report Cards page: whose marks are all locked, and which courses still wait. */
export const getReportCardReadiness = async (periodId: string) =>
  (await apiClient<Envelope<{ students: CommentsStatus[] }>>(`${base}/reporting-periods/${periodId}/report-cards`)).data.students

// ── A class's marks for a period. Every change answers the whole sheet. ──

const sheet = (classId: string, periodId: string) => `${base}/classes/${classId}/marks/${periodId}`
const sheetRefusals = [400, 403, 404, 409]

export const getMarkSheet = async (classId: string, periodId: string) =>
  (await apiClient<Envelope<MarkSheet>>(sheet(classId, periodId), { expected: sheetRefusals })).data

export const saveMarks = async (classId: string, periodId: string, students: MarkEntryInput[], opts: { keepalive?: boolean } = {}) =>
  (await apiClient<Envelope<MarkSheet>>(sheet(classId, periodId), { method: 'PUT', body: { students }, expected: sheetRefusals, ...opts })).data

const act = (what: 'submit' | 'reopen' | 'lock') => async (classId: string, periodId: string, body: { note?: string } = {}) =>
  (await apiClient<Envelope<MarkSheet>>(`${sheet(classId, periodId)}/${what}`, { method: 'POST', body, expected: sheetRefusals })).data
/** 409 INCOMPLETE while something is missing. */
export const submitMarks = act('submit')
/** The teacher takes them back, or the office returns them with a note. */
export const reopenMarks = act('reopen')
/** Locks them. A final becomes the student's permanent record. */
export const lockMarks = act('lock')

/** Marks for one student who joined after the sheet was locked; theirs are locked at once. 409 INCOMPLETE while something is missing. */
export const addLateMarks = async (classId: string, periodId: string, entry: MarkEntryInput) =>
  (await apiClient<Envelope<MarkSheet>>(`${sheet(classId, periodId)}/late`, { method: 'POST', body: entry, expected: sheetRefusals })).data

/** Corrects one locked entry; the reason is kept with it. */
export const correctMark = async (resultId: string, body: Omit<MarkEntryInput, 'attemptId'> & { reason: string }) =>
  (await apiClient<Envelope<MarkSheet>>(`${base}/results/${resultId}`, { method: 'PATCH', body, expected: sheetRefusals })).data

// ── A student's record. Every change answers the whole record. ──

const student = (studentId: string) => `${base}/students/${studentId}/record`
const changeRecord = async (path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: object) =>
  (await apiClient<Envelope<HighSchoolRecord>>(path, { method, ...(body && { body }), expected: sheetRefusals })).data

/** 404 NO_RECORD for a student in Grade 8 or below. */
export const getHighSchoolRecord = async (studentId: string) => (await apiClient<Envelope<HighSchoolRecord>>(student(studentId), { expected: [404] })).data
export const saveRecordDetails = (studentId: string, body: Partial<RecordDetails>) => changeRecord(student(studentId), 'PATCH', body)
/** What it was when the student left a class: a withdrawal a transcript shows, or nothing to record. */
export const decideLeaving = (studentId: string, attemptId: string, body: { as: 'withdrawn' | 'void'; mark?: number; reason?: string }) =>
  changeRecord(`${student(studentId)}/courses/${attemptId}/leaving`, 'PUT', body)
export const setCountsAs = (studentId: string, attemptId: string, body: { countsAs: string | null; substitution?: boolean; reason?: string }) =>
  changeRecord(`${student(studentId)}/courses/${attemptId}/counts-as`, 'PUT', body)
export const setTranscriptNotes = (studentId: string, attemptId: string, notes: string[]) =>
  changeRecord(`${student(studentId)}/courses/${attemptId}/transcript-notes`, 'PUT', { notes })
export const addPriorCredit = (studentId: string, body: PriorCreditInput) => changeRecord(`${student(studentId)}/prior`, 'POST', body)
export const updatePriorCredit = (studentId: string, attemptId: string, body: PriorCreditInput) => changeRecord(`${student(studentId)}/prior/${attemptId}`, 'PATCH', body)
export const deletePriorCredit = (studentId: string, attemptId: string) => changeRecord(`${student(studentId)}/prior/${attemptId}`, 'DELETE')
export const addCommunityHours = (studentId: string, body: HoursInput) => changeRecord(`${student(studentId)}/hours`, 'POST', body)
export const updateCommunityHours = (studentId: string, entryId: string, body: HoursInput) => changeRecord(`${student(studentId)}/hours/${entryId}`, 'PATCH', body)
export const deleteCommunityHours = (studentId: string, entryId: string) => changeRecord(`${student(studentId)}/hours/${entryId}`, 'DELETE')
/** `how: null` takes it back. */
export const setRequirement = (studentId: string, requirement: RequirementId, body: { how: string | null; metOn?: string | null; mark?: number | null; note?: string }) =>
  changeRecord(`${student(studentId)}/requirements/${requirement}`, 'PUT', body)
export const getCorrections = async (attemptId: string) => (await apiClient<Envelope<{ corrections: RecordCorrection[] }>>(`${base}/corrections/${attemptId}`)).data.corrections

// ── Transcripts: only for a school that can grant credits ──

/** Null for a school that never could grant Ontario credits: it has no transcripts. */
export const getTranscript = async (studentId: string): Promise<Transcript | null> => {
  try {
    return (await apiClient<Envelope<Transcript>>(`${base}/students/${studentId}/transcript`, { expected: [403, 404] })).data
  } catch (err) {
    if (isApiError(err) && err.status === 403) return null
    throw err
  }
}
/** 409 NOT_READY, or CHANGED when the record is no longer what `stamp` stands for. */
export const issueTranscript = async (studentId: string, body: { issuedTo: string; reason?: string; stamp: string }) =>
  (await apiClient<Envelope<TranscriptIssue>>(`${base}/students/${studentId}/transcripts`, { method: 'POST', body, expected: sheetRefusals })).data
/** The same student: everything on the other record moves to this one, for good. */
export const joinRecord = async (studentId: string, recordId: string) =>
  (await apiClient<Envelope<Transcript>>(`${student(studentId)}/same-as/${recordId}`, { method: 'POST', expected: sheetRefusals })).data
/** Somebody else: it isn't asked again. */
export const keepRecordsApart = async (studentId: string, recordId: string) =>
  (await apiClient<Envelope<Transcript>>(`${student(studentId)}/not-same-as/${recordId}`, { method: 'POST', expected: sheetRefusals })).data

const fetchPdf = async (path: string, failed: string): Promise<Blob> => {
  const token = typeof window === 'undefined' ? null : localStorage.getItem('auth_token')
  const response = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${path}`, { headers: { ...(token && { Authorization: `Bearer ${token}` }) } })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    await handleSessionFailure(response.status, body, token)
    throw new ApiError(refusalText(response.status, body) || `${failed}. Try again.`, { status: response.status, code: body?.code })
  }
  return response.blob()
}

/** An unofficial copy of the record as it is now, or an issued transcript for the Ministry's blank form. */
export const transcriptPdf = (of: { studentId: string } | { issueId: string }): Promise<Blob> =>
  fetchPdf('issueId' in of ? `${base}/transcripts/${of.issueId}/transcript.pdf` : `${base}/students/${of.studentId}/transcript.pdf`, 'The transcript couldn’t be printed')
