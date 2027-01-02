// src/services/activityService.ts: Admin Panel → Activity log (full administrators).

import apiClient from './apiClient'
import { activityQuery, type ActivityEntry, type ActivityFilterChoices, type ActivityFilters, type SignInFilters, type SignInRecord } from '@/lib/activityLog'

type Answer<T> = { status: string; data: T }

/** One page of changes, newest first. */
export const getActivity = async (filters: ActivityFilters, before: string | null): Promise<{ rows: ActivityEntry[]; next: string | null }> => {
  const { data } = await apiClient<Answer<{ entries: ActivityEntry[]; next: string | null }>>(`/activity${activityQuery({ ...filters, before })}`)
  return { rows: data.entries, next: data.next }
}

/** The kinds of change, and everyone who has made one. */
export const getActivityFilters = async (): Promise<ActivityFilterChoices> =>
  (await apiClient<Answer<ActivityFilterChoices>>('/activity/filters')).data

/** One page of sign-ins, newest first. */
export const getActivitySignIns = async (filters: SignInFilters, before: string | null): Promise<{ rows: SignInRecord[]; next: string | null }> => {
  const { data } = await apiClient<Answer<{ signIns: SignInRecord[]; next: string | null }>>(`/activity/sign-ins${activityQuery({ ...filters, before })}`)
  return { rows: data.signIns, next: data.next }
}
