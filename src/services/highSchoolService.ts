// services/highSchoolService.ts
// School Settings → High school: the school's own switch for Grades 9 to 12,
// and asking SchoolMule to confirm that it can grant Ontario credits.

import apiClient from './apiClient'
import type { HighSchoolSettings, HighSchoolSettingsInput } from './types/highSchool'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/high-school'

export const getHighSchoolSettings = async () => (await apiClient<Envelope<HighSchoolSettings>>(`${base}/settings`)).data

/** 409 GRADES_IN_USE when this year has students or classes above the new highest grade. */
export const saveHighSchoolSettings = async (body: HighSchoolSettingsInput) =>
  (await apiClient<Envelope<HighSchoolSettings>>(`${base}/settings`, { method: 'PUT', body, expected: [400, 409] })).data

export const requestCreditAuthority = async () =>
  (await apiClient<Envelope<HighSchoolSettings>>(`${base}/credit-request`, { method: 'POST', expected: [400, 409] })).data
