// Finance → Tuition → Statements. Admin-only (finance). The school year comes
// from the X-School-Year header apiClient sends; the period is two 'YYYY-MM'
// months inside it. The PDFs are made on the server; the page shows them.

import apiClient, { ApiError, handleSessionFailure } from './apiClient'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import type { ApiEnvelope } from './types/finance'
import type {
  SendStatementsInput,
  StatementEmailPreview,
  StatementPeriodInput,
  StatementReview,
  StatementRunDelivery,
  StatementRunSummary,
  StatementSettings,
  StatementSettingsInput,
  StatementSetup,
  StatementWords,
} from './types/tuitionStatements'

const BASE = '/finance/statements'
const fam = (familyId: string) => `${BASE}/families/${encodeURIComponent(familyId)}`
const run = (runId: string) => `${BASE}/runs/${encodeURIComponent(runId)}`

/** ?from=2026-09&to=2026-12&includeEarlier=1 */
export const periodQuery = (p: StatementPeriodInput, extra: Record<string, string> = {}): string => {
  const qs = new URLSearchParams({ from: p.from, to: p.to, ...(p.includeEarlier ? { includeEarlier: '1' } : {}), ...extra })
  return qs.toString()
}

export const getStatementSetup = () => apiClient<ApiEnvelope<StatementSetup>>(`${BASE}/setup`)

/** Every family's statement for the period (and the period is remembered for next time). */
export const reviewStatements = (p: StatementPeriodInput) =>
  apiClient<ApiEnvelope<StatementReview>, StatementPeriodInput>(`${BASE}/preview`, { method: 'POST', body: p })

/** Where a family's statement PDF (or picture, for the app) is. */
export const statementFilePath = (familyId: string, p: StatementPeriodInput, format: 'pdf' | 'png' = 'pdf', download = false) =>
  `${fam(familyId)}/${format}?${periodQuery(p, download ? { download: '1' } : {})}`

/** Where a sent statement's PDF (or picture) is: the snapshot as it went. */
export const sentStatementFilePath = (runId: string, itemId: string, format: 'pdf' | 'png' = 'pdf', download = false) =>
  `${run(runId)}/items/${encodeURIComponent(itemId)}/${format}${download ? '?download=1' : ''}`

export const previewStatementEmail = (familyId: string, p: StatementPeriodInput & StatementWords) =>
  apiClient<ApiEnvelope<StatementEmailPreview>, StatementPeriodInput & StatementWords>(`${fam(familyId)}/email`, { method: 'POST', body: p })

/** The family's statement to the signed-in person only, subject marked [Test]. */
export const sendTestStatement = (familyId: string, p: StatementPeriodInput & StatementWords) =>
  apiClient<ApiEnvelope<{ to: string }>, StatementPeriodInput & StatementWords>(`${fam(familyId)}/test`, { method: 'POST', body: p })

/** Queues the reviewed statements. 409 STALE (data.families) when a row changed since the review; 409 BUSY when some are still going out. */
export const sendStatements = (body: SendStatementsInput) =>
  apiClient<ApiEnvelope<StatementRunDelivery>, SendStatementsInput>(`${BASE}/send`, { method: 'POST', body })

export const listStatementRuns = () => apiClient<ApiEnvelope<StatementRunSummary[]>>(`${BASE}/runs`)

export const getStatementRun = (runId: string) => apiClient<ApiEnvelope<StatementRunDelivery>>(`${run(runId)}/delivery`)

export const retryStatementRun = async (runId: string): Promise<ApiEnvelope<StatementRunDelivery>> => {
  const res = await apiClient<ApiEnvelope<{ retried: number; delivery: StatementRunDelivery }>>(`${run(runId)}/retry`, { method: 'POST' })
  return { ...res, data: res.data?.delivery } as ApiEnvelope<StatementRunDelivery>
}

export const cancelStatementRun = (runId: string) =>
  apiClient<ApiEnvelope<{ cancelled: number; delivery: StatementRunDelivery }>>(`${run(runId)}/cancel`, { method: 'POST' })

export const removeStatementRun = (runId: string) =>
  apiClient<ApiEnvelope<{ removed: boolean }>>(run(runId), { method: 'DELETE' })

export const resendStatement = (runId: string, itemId: string) =>
  apiClient<ApiEnvelope<StatementRunDelivery>>(`${run(runId)}/items/${encodeURIComponent(itemId)}/resend`, { method: 'POST' })

export const getStatementSettings = () => apiClient<ApiEnvelope<StatementSettings>>(`${BASE}/settings`)

export const saveStatementSettings = (body: StatementSettingsInput) =>
  apiClient<ApiEnvelope<StatementSettings>, StatementSettingsInput>(`${BASE}/settings`, { method: 'PUT', body })

export const resetStatementSettings = () =>
  apiClient<ApiEnvelope<StatementSettings>>(`${BASE}/settings/reset`, { method: 'POST' })

// ── Files (browser) ──────────────────────────────────────────────────────

async function fetchFile(path: string, fallback: string): Promise<{ blob: Blob; fileName: string }> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null
  const { selectedYearId } = useSchoolYearStore.getState()
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (selectedYearId) headers['X-School-Year'] = selectedYearId
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}${path}`, { headers })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: res.statusText }))
    await handleSessionFailure(res.status, body, token)
    throw new ApiError(body.message || 'Could not make the statement', { status: res.status, code: body.code, data: body.data })
  }
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
  const plain = /filename="?([^";]+)"?/i.exec(disposition)
  const fileName = star ? decodeURIComponent(star[1].trim()) : plain ? plain[1].trim() : fallback
  return { blob: await res.blob(), fileName }
}

/** The PDF as an object URL to show in a frame. Revoke it when done. */
export async function statementObjectUrl(path: string): Promise<{ url: string; fileName: string }> {
  const { blob, fileName } = await fetchFile(path, 'Tuition statement.pdf')
  return { url: URL.createObjectURL(blob), fileName }
}

/** Saves the PDF. */
export async function downloadStatement(path: string, fallbackName = 'Tuition statement.pdf'): Promise<void> {
  const { blob, fileName } = await fetchFile(path, fallbackName)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
