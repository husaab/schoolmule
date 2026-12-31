// services/muleyService.ts
// Muley's backend (/api/assistant). A turn is a POST whose answer is a stream
// of JSON lines, read as it arrives; everything else is plain JSON through
// apiClient. The stream carries the same token and school year apiClient
// sends, and a dead session signs out the same way.

import apiClient, { handleSessionFailure } from './apiClient'
import { refusalText } from '@/lib/readOnly'
import { getToken } from './authService'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { createNdjsonParser } from '@/lib/muley/ndjson'
import type { ProposedAction, ShownMessage, StreamEvent } from '@/lib/muley/types'
import type { MuleyLogEntry } from '@/lib/muley/log'

const baseURL = process.env.NEXT_PUBLIC_BASE_URL

/** Tells the server this client shows the AI notice (lib/muley/notice); without it the server hides Muley. */
export const MULEY_CLIENT_HEADER = { 'X-Muley-Client': '2' } as const

export type MuleySettings = {
  enabled: boolean
  reason?: string
  message?: string
  view?: string
  capabilities?: { writes: boolean }
  maxMessageLength?: number
  /** The AI notice for this person's view, and whether they have pressed Continue on it. */
  notice?: { version: number; accepted: boolean }
}

export type ConversationStub = { id: string; title: string | null; createdAt: string; lastMessageAt: string }
export type StoredConversation = { id: string; title: string | null; messages: ShownMessage[]; actions?: ProposedAction[] }

export type TurnBody = {
  message: string
  conversationId?: string | null
  choice?: { ref: string | null } | null
  /** Images uploaded with uploadAttachment, sent with this message. */
  attachments?: { id: string; name: string }[] | null
  pageContext?: { route: string; classId: string | null } | null
}

/** A turn refused before it started (the server answered with an error, not a stream). */
export class TurnRefused extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
    this.name = 'TurnRefused'
  }
}

// The server pings every 15 seconds while it works: this long with nothing at all means the connection is gone.
const SILENCE_MS = 45_000

/**
 * Send one message and hand every event of the answer to onEvent as it
 * arrives. Resolves when the stream ends. Throws TurnRefused when the server
 * refuses the turn, and an AbortError when `signal` stops it.
 */
export async function streamTurn(body: TurnBody, onEvent: (event: StreamEvent) => void, { signal }: { signal?: AbortSignal } = {}): Promise<void> {
  const token = getToken()
  const year = useSchoolYearStore.getState().selectedYearId
  const silence = new AbortController()
  const stop = () => silence.abort()
  signal?.addEventListener('abort', stop)

  let timer: ReturnType<typeof setTimeout> | undefined
  const wake = () => {
    clearTimeout(timer)
    timer = setTimeout(stop, SILENCE_MS)
  }
  wake()

  try {
    const res = await fetch(`${baseURL}/assistant/turns`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/x-ndjson',
        ...MULEY_CLIENT_HEADER,
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(year && { 'X-School-Year': year }),
      },
      body: JSON.stringify(body),
      signal: silence.signal,
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      await handleSessionFailure(res.status, data, token)
      throw new TurnRefused(res.status, data?.code || 'REFUSED', refusalText(res.status, data) || "Muley couldn't answer that.")
    }

    const parser = createNdjsonParser((value) => {
      if (value && typeof value === 'object' && typeof (value as { t?: unknown }).t === 'string') onEvent(value as StreamEvent)
    })
    const reader = res.body?.getReader()
    if (!reader) {
      parser.push(await res.text())
      parser.end()
      return
    }
    const decoder = new TextDecoder()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      wake()
      parser.push(decoder.decode(value, { stream: true }))
    }
    parser.push(decoder.decode())
    parser.end()
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
}

export type AttachmentUpload = { id: string; name: string; size: number }
/** What uploadAttachment takes on this platform: a File the browser picked. */
export type AttachmentSource = Blob & { name?: string }

/** An upload the server refused (not an image, too large, changes switched off). */
export class AttachmentRefused extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
    this.name = 'AttachmentRefused'
  }
}

/** Upload one image for Muley to use (a new school stamp, logo or signature). Nothing is changed by it. */
export async function uploadAttachment(file: AttachmentSource): Promise<AttachmentUpload> {
  const token = getToken()
  const year = useSchoolYearStore.getState().selectedYearId
  const form = new FormData()
  form.append('file', file, file.name || 'image')
  const res = await fetch(`${baseURL}/assistant/attachments`, {
    method: 'POST',
    headers: { ...MULEY_CLIENT_HEADER, ...(token && { Authorization: `Bearer ${token}` }), ...(year && { 'X-School-Year': year }) },
    body: form,
  })
  const data = (await res.json().catch(() => ({}))) as { code?: string; message?: string; data?: AttachmentUpload }
  if (!res.ok || !data.data) {
    await handleSessionFailure(res.status, data, token)
    throw new AttachmentRefused(res.status, data.code || 'REFUSED', refusalText(res.status, data) || "The image couldn't be uploaded.")
  }
  return data.data
}

/** A recording the server couldn't turn into text (too long, nothing heard, voice unavailable). */
export class TranscribeRefused extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
    this.name = 'TranscribeRefused'
  }
}

/** Turn a short recording into text for the composer. Nothing is stored. */
export async function transcribeAudio(audio: Blob, filename = 'recording'): Promise<string> {
  const token = getToken()
  const year = useSchoolYearStore.getState().selectedYearId
  const form = new FormData()
  form.append('audio', audio, filename)
  const res = await fetch(`${baseURL}/assistant/transcribe`, {
    method: 'POST',
    headers: { ...MULEY_CLIENT_HEADER, ...(token && { Authorization: `Bearer ${token}` }), ...(year && { 'X-School-Year': year }) },
    body: form,
  })
  const data = (await res.json().catch(() => ({}))) as { code?: string; message?: string; data?: { text: string } }
  if (!res.ok || !data.data) {
    await handleSessionFailure(res.status, data, token)
    throw new TranscribeRefused(res.status, data.code || 'REFUSED', refusalText(res.status, data) || "Your recording couldn't be turned into text. Try again, or type your message.")
  }
  return data.data.text
}

export const getMuleySettings = async (): Promise<MuleySettings> =>
  (await apiClient<{ status: string; data: MuleySettings }>('/assistant/settings', { headers: { ...MULEY_CLIENT_HEADER } })).data

/** The person pressed Continue on the AI notice: `version` is the one they were shown. */
export const acceptNotice = async (version: number): Promise<{ version: number; accepted: boolean }> =>
  (await apiClient<{ status: string; data: { notice: { version: number; accepted: boolean } } }>('/assistant/notice', {
    method: 'POST',
    body: { version },
    headers: { ...MULEY_CLIENT_HEADER },
  })).data.notice

export const listConversations = async (): Promise<ConversationStub[]> =>
  (await apiClient<{ status: string; data: ConversationStub[] }>('/assistant/conversations')).data

export const getConversation = async (id: string): Promise<StoredConversation> =>
  (await apiClient<{ status: string; data: StoredConversation }>(`/assistant/conversations/${encodeURIComponent(id)}`)).data

export const renameConversation = (id: string, title: string) =>
  apiClient(`/assistant/conversations/${encodeURIComponent(id)}`, { method: 'PATCH', body: { title } })

export const deleteConversation = (id: string) =>
  apiClient(`/assistant/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' })

// A prepared change. A refusal is an ApiError whose `data` says more: the
// students whose values moved since the preview (`conflicts`), or the change
// as it now stands (`action`).
const actionPath = (id: string, step: string) => `/assistant/actions/${encodeURIComponent(id)}/${step}`

/**
 * Save a change. `hash` is the one the preview came with; `key` is the same
 * for every try of one press, so a retry after a dropped connection can't
 * save twice.
 */
export const applyAction = async (id: string, hash: string, key: string): Promise<ProposedAction> =>
  (await apiClient<{ status: string; data: ProposedAction }>(actionPath(id, 'apply'), {
    method: 'POST',
    body: { expectedHash: hash },
    headers: { 'Idempotency-Key': key },
  })).data

export const undoAction = async (id: string, key: string): Promise<ProposedAction> =>
  (await apiClient<{ status: string; data: ProposedAction }>(actionPath(id, 'undo'), {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
  })).data

export const dismissAction = async (id: string): Promise<ProposedAction> =>
  (await apiClient<{ status: string; data: ProposedAction }>(actionPath(id, 'dismiss'), { method: 'POST' })).data

// ── The platform owner's switches (Observe → Muley) ───────────────

export type MuleySchoolSwitches = {
  enabled: boolean
  roleTeacher: boolean
  roleAdmin: boolean
  roleParent: boolean
  /** Muley may prepare changes for the person to save. */
  allowWrites: boolean
  allowOutward: boolean
  selfServe: boolean
  transcriptRetentionDays: number
}

export type MuleySchool = {
  school: string
  name: string
  settings: MuleySchoolSwitches
  updatedAt: string | null
  lastThirtyDays: { conversations: number; people: number; changesSaved: number }
}

/** Every school with its switches, and whether the backend's kill switch is thrown. */
export const listMuleySchools = async (): Promise<{ schools: MuleySchool[]; killSwitch: boolean }> => {
  const res = await apiClient<{ status: string; data: MuleySchool[]; killSwitch?: boolean }>('/assistant/platform/settings')
  return { schools: res.data, killSwitch: Boolean(res.killSwitch) }
}

/** Change some of a school's switches. -> all of them, as saved. */
export const saveMuleySchool = async (school: string, patch: Partial<MuleySchoolSwitches>): Promise<MuleySchoolSwitches> =>
  (await apiClient<{ status: string; data: MuleySchoolSwitches }>(`/assistant/platform/settings/${encodeURIComponent(school)}`, { method: 'PUT', body: patch })).data

// ── Every school's conversations (Observe → Muley, platform owner) ──

export type MuleyChatPerson = { userId: string; name: string; email: string | null }

export type MuleyChatSummary = {
  id: string
  school: string
  schoolName: string
  view: 'ADMIN' | 'TEACHER' | 'PARENT'
  title: string | null
  createdAt: string
  lastMessageAt: string
  person: MuleyChatPerson
  /** How many messages the person sent. */
  questions: number
  tokens: number
  changesSaved: number
}

export type MuleyChat = Omit<MuleyChatSummary, 'questions' | 'tokens' | 'changesSaved'> & { messages: ShownMessage[]; actions: ProposedAction[] }

export type MuleyChatFilters = { school?: string | null; view?: string | null; q?: string | null; before?: string | null }

/** One page of every school's conversations, newest first; `next` asks for the page after. */
export const listAllMuleyChats = async ({ school, view, q, before }: MuleyChatFilters = {}): Promise<{ conversations: MuleyChatSummary[]; next: string | null }> => {
  const query = new URLSearchParams()
  if (school) query.set('school', school)
  if (view) query.set('view', view)
  if (q) query.set('q', q)
  if (before) query.set('before', before)
  const qs = query.toString()
  return (await apiClient<{ status: string; data: { conversations: MuleyChatSummary[]; next: string | null } }>(`/assistant/platform/conversations${qs ? `?${qs}` : ''}`)).data
}

/** Any conversation as the person saw it. The server notes on the school's audit log that it was read. */
export const getAnyMuleyChat = async (id: string): Promise<MuleyChat> =>
  (await apiClient<{ status: string; data: MuleyChat }>(`/assistant/platform/conversations/${encodeURIComponent(id)}`)).data

// ── The school's log (Admin Panel → Muley activity) ───────────────

/** One page of the school's log, newest first; `next` asks for the page after. */
export const getMuleyLog = async ({ status, before }: { status?: string | null; before?: string | null } = {}): Promise<{ entries: MuleyLogEntry[]; next: string | null }> => {
  const query = new URLSearchParams()
  if (status) query.set('status', status)
  if (before) query.set('before', before)
  const qs = query.toString()
  const res = await apiClient<{ status: string; data: MuleyLogEntry[]; next: string | null }>(`/assistant/log${qs ? `?${qs}` : ''}`)
  return { entries: res.data, next: res.next }
}
