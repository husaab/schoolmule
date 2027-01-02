// services/schoolGradingService.ts
// /api/grading: how the school grades in the school year the app is on.

import apiClient, { isApiError } from './apiClient'
import type { KindergartenGrade, SchoolGrading } from '@/reportkit/grading'
import type { DocType } from '@/reportkit/types'
import type { GradingPageData, GradingRefusal, RatingReplacements } from './types/schoolGrading'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/grading'

/** What everything that words a mark reads: any signed-in staff member or parent. */
export const getSchoolGrading = async () => (await apiClient<Envelope<{ grading: SchoolGrading }>>(base)).data.grading

/** The Grading page (`school_setup`). */
export const getGradingPage = async () => (await apiClient<Envelope<GradingPageData>>(`${base}/settings`)).data

/**
 * 400 GRADING_PROBLEMS says what is wrong; 409 RATINGS_IN_USE asks what becomes
 * of ratings the new scale doesn't have (`refusalOf`), to be sent as `replace`.
 */
export const saveSchoolGrading = async (grading: SchoolGrading, replace?: RatingReplacements) =>
  (await apiClient<Envelope<GradingPageData & { changedRatings: number }>>(base, { method: 'PUT', body: { grading, ...(replace ? { replace } : {}) }, expected: [400, 409] })).data

/** 409 when the school already has skills for that document. */
export const addStarterSkills = async (grade: KindergartenGrade, documentType: DocType) =>
  (await apiClient<Envelope<{ groups: number; items: number }>>(`${base}/starter-skills`, { method: 'POST', body: { grade, documentType }, expected: [409] })).data

/** What a refused save answered beside its message. */
export const refusalOf = (err: unknown): GradingRefusal =>
  isApiError(err) && typeof err.data === 'object' && err.data !== null ? (err.data as GradingRefusal) : {}
