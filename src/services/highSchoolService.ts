// services/highSchoolService.ts
// Grades 9 to 12 (/api/high-school): the school's own switch and asking
// SchoolMule to confirm its Ontario credits, its courses, and each reporting
// period's marks.

import apiClient from './apiClient'
import type {
  Course, CourseInput, CourseList, HighSchoolSettings, HighSchoolSettingsInput, MarkEntryInput, MarkSheet, MinistryCourse, PeriodClass, ReportingPeriod, ReportingPeriodInput,
} from './types/highSchool'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/high-school'

export const getHighSchoolSettings = async () => (await apiClient<Envelope<HighSchoolSettings>>(`${base}/settings`)).data

/** 409 GRADES_IN_USE when this year has students or classes above the new highest grade. */
export const saveHighSchoolSettings = async (body: HighSchoolSettingsInput) =>
  (await apiClient<Envelope<HighSchoolSettings>>(`${base}/settings`, { method: 'PUT', body, expected: [400, 409] })).data

export const requestCreditAuthority = async () =>
  (await apiClient<Envelope<HighSchoolSettings>>(`${base}/credit-request`, { method: 'POST', expected: [400, 409] })).data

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

/** Every class it reports on for the office; a teacher's own classes for a teacher. */
export const getPeriodClasses = async (periodId: string) =>
  (await apiClient<Envelope<{ period: ReportingPeriod; classes: PeriodClass[] }>>(`${base}/reporting-periods/${periodId}/classes`)).data.classes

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

/** Corrects one locked entry; the reason is kept with it. */
export const correctMark = async (resultId: string, body: Omit<MarkEntryInput, 'attemptId'> & { reason: string }) =>
  (await apiClient<Envelope<MarkSheet>>(`${base}/results/${resultId}`, { method: 'PATCH', body, expected: sheetRefusals })).data
