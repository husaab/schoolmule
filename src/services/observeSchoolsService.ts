// services/observeSchoolsService.ts
// Observe → Schools (platform owner only): create a school, place it on the
// public /signup directory, upload its logo, invite its administrators,
// suspend or resume it, look after what it pays, and see who has been starting schools on /start.

import apiClient from './apiClient'
import { apiUpload } from './apiUpload'
import type {
  AdminInviteInput, CreateSchoolResult, ObserveSchool, SchoolAdmin, SchoolLogoResult, SchoolMediaLibrary, SchoolSignups,
} from './types/observeSchools'
import type { AgreedTerm } from './types/billing'
import type { ObserveHighSchool } from './types/highSchool'

type Envelope<T> = { status: string; message?: string; data: T }
const base = '/observe/schools'
const at = (code: string) => `${base}/${encodeURIComponent(code)}`

export const listSchools = async () => (await apiClient<Envelope<ObserveSchool[]>>(base)).data

export const createSchool = async (body: { name: string; showOnSignup: boolean; position: number | null; admins: AdminInviteInput[] }) =>
  (await apiClient<Envelope<CreateSchoolResult>>(base, { method: 'POST', body })).data

export const updateSchool = async (code: string, patch: { name?: string; showOnSignup?: boolean }) =>
  (await apiClient<Envelope<ObserveSchool>>(at(code), { method: 'PATCH', body: patch })).data

export const moveSchool = async (code: string, direction: 'up' | 'down') =>
  (await apiClient<Envelope<ObserveSchool>>(`${at(code)}/move`, { method: 'POST', body: { direction } })).data

export const setSchoolMediaLibrary = async (code: string, patch: { enabled?: boolean; familiesEnabled?: boolean; limitGb?: number }) =>
  (await apiClient<Envelope<SchoolMediaLibrary>>(`${at(code)}/media-library`, { method: 'PATCH', body: patch })).data

type CreditPeriodInput = { grantedOn: string; endedOn: string | null; note: string | null }
/** The school may grant Ontario credits in this period. 409 OVERLAPS beside another one. */
export const addCreditPeriod = (code: string, body: CreditPeriodInput) =>
  apiClient<Envelope<ObserveHighSchool>>(`${at(code)}/credit-authority`, { method: 'POST', body, expected: [400, 409] })
/** Corrects a period, or ends it by giving its last day. */
export const changeCreditPeriod = (code: string, authorityId: string, body: CreditPeriodInput) =>
  apiClient<Envelope<ObserveHighSchool>>(`${at(code)}/credit-authority/${encodeURIComponent(authorityId)}`, { method: 'PATCH', body, expected: [400, 409] })

export const deleteSchool = async (code: string) =>
  (await apiClient<Envelope<{ code: string }>>(at(code), { method: 'DELETE' })).data

/** Stops the whole school until it is resumed. On a suspended school it changes the reason. */
export const suspendSchool = async (code: string, reason: string) =>
  (await apiClient<Envelope<ObserveSchool>>(`${at(code)}/suspend`, { method: 'POST', body: { reason } })).data

export const resumeSchool = async (code: string) =>
  (await apiClient<Envelope<ObserveSchool>>(`${at(code)}/resume`, { method: 'POST' })).data

/** Adds days (1 to 90) to the free trial: to its end, or to now once it is over. */
export const extendTrial = (code: string, days: number) => apiClient<Envelope<unknown>>(`${at(code)}/trial`, { method: 'POST', body: { days } })

/** A school that never pays: no trial, no notices, never read-only. */
export const setBillingExempt = (code: string, exempt: boolean) => apiClient<Envelope<unknown>>(`${at(code)}/billing-exempt`, { method: 'POST', body: { exempt } })

/** A monthly price of the school's own, in cents; null takes it away. */
export const setCustomPrice = (code: string, monthlyCents: number | null) => apiClient<Envelope<unknown>>(`${at(code)}/custom-price`, { method: 'POST', body: { monthlyCents } })

/**
 * Forgets the school's customer in Stripe and everything known from it: its
 * subscription, its plan and that it ever paid. Changes nothing in Stripe.
 * 409 HAS_SUBSCRIPTION while Stripe can still charge it, CHANGED when it has
 * been at checkout meanwhile.
 */
export const forgetStripeCustomer = (code: string) => apiClient<Envelope<unknown>>(`${at(code)}/forget-stripe-customer`, { method: 'POST', expected: [409] })

/** Starts billing a school that was here before plans, at the price agreed with it. Its full administrators are asked for a card. */
export const startBilling = (code: string, terms: AgreedTerm[]) => apiClient<Envelope<unknown>>(`${at(code)}/billing/start`, { method: 'POST', body: { terms }, expected: [400, 409] })

/** All of the terms, the billed months as they were. 409 MONTH_ALREADY_BILLED. */
export const editBillingTerms = (code: string, terms: AgreedTerm[]) => apiClient<Envelope<unknown>>(`${at(code)}/billing/terms`, { method: 'PUT', body: { terms }, expected: [400, 409] })

/** Ends its plan in Stripe at once and gives nothing back; the school pays nothing again. */
export const stopBilling = (code: string) => apiClient<Envelope<unknown>>(`${at(code)}/billing/stop`, { method: 'POST', expected: [409] })

/** Whether not paying makes the school read-only after seven days, as for a school that signed itself up. */
export const setBillingEnforced = (code: string, enforced: boolean) => apiClient<Envelope<unknown>>(`${at(code)}/billing/enforced`, { method: 'POST', body: { enforced }, expected: [409] })

export const listSchoolSignups = async () => (await apiClient<Envelope<SchoolSignups>>(`${base}/signups`)).data

export const uploadSchoolLogo = async (code: string, file: Blob, fileName = 'logo.png') => {
  const form = new FormData()
  form.append('logo', file, fileName)
  return (await apiUpload<Envelope<SchoolLogoResult>>(`${at(code)}/logo`, form, { method: 'PUT' })).data
}

export const removeSchoolLogo = async (code: string) =>
  (await apiClient<Envelope<{ logoUrl: null }>>(`${at(code)}/logo`, { method: 'DELETE' })).data

export const listSchoolAdmins = async (code: string) =>
  (await apiClient<Envelope<SchoolAdmin[]>>(`${at(code)}/admins`)).data

export const inviteSchoolAdmin = async (code: string, body: AdminInviteInput) =>
  (await apiClient<Envelope<{ admin: SchoolAdmin; inviteSent: boolean }>>(`${at(code)}/admins`, { method: 'POST', body })).data

export const resendSchoolAdminInvite = async (code: string, userId: string) =>
  (await apiClient<Envelope<SchoolAdmin>>(`${at(code)}/admins/${encodeURIComponent(userId)}/resend`, { method: 'POST' })).data

export const revokeSchoolAdminInvite = async (code: string, userId: string) =>
  (await apiClient<Envelope<{ userId: string }>>(`${at(code)}/admins/${encodeURIComponent(userId)}`, { method: 'DELETE' })).data
