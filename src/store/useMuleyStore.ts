// src/store/useMuleyStore.ts
// Muley's panel: whether it is open, what is typed, and the conversation on
// screen. Only the panel's place (open, the conversation id, the draft) is
// kept, in this tab's session storage, under the person and view it belongs
// to; the messages themselves always come back from the server.
//
// A change Muley prepared is saved, undone or dismissed only from here, when
// the person presses the button on its card. A save tells any open page that
// shows the same data to reload (lib/muley/dataChanges).

import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { muleyReducer } from '@/lib/muley/reducer'
import { EMPTY_THREAD, type ActionConflict, type ActionProblem, type ProposedAction, type StreamEvent, type ThreadState } from '@/lib/muley/types'
import { announceDataChange } from '@/lib/muley/dataChanges'
import { saysSchoolIsPaused } from '@/lib/readOnly'
import { isApiError } from '@/services/apiClient'
import {
  acceptNotice,
  applyAction,
  dismissAction,
  undoAction,
  uploadAttachment,
  type AttachmentSource,
  deleteConversation as removeConversation,
  getConversation,
  getMuleySettings,
  listConversations,
  streamTurn,
  TurnRefused,
  type ConversationStub,
  type TurnBody,
} from '@/services/muleyService'
import type { MuleyConfig } from '@/lib/muley/visibility'

type Client = {
  streamTurn: typeof streamTurn
  getMuleySettings: typeof getMuleySettings
  acceptNotice: typeof acceptNotice
  getConversation: typeof getConversation
  listConversations: typeof listConversations
  deleteConversation: typeof removeConversation
  applyAction: typeof applyAction
  undoAction: typeof undoAction
  dismissAction: typeof dismissAction
  uploadAttachment: typeof uploadAttachment
}

const REAL: Client = { streamTurn, getMuleySettings, acceptNotice, getConversation, listConversations, deleteConversation: removeConversation, applyAction, undoAction, dismissAction, uploadAttachment }
let client: Client = REAL
/** Tests swap the backend for a fake. */
export const setMuleyClient = (replacement: Partial<Client> | null) => {
  client = replacement ? { ...client, ...replacement } : REAL
}

type Step = 'apply' | 'undo' | 'dismiss'

// One key per press, kept until the server has answered it: pressing again
// after a dropped connection is the same press, and the server saves it once.
const pressKeys = new Map<string, string>()
// Not a secret: it only tells two tries of one press apart from two presses.
const newKey = () => {
  const random = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto
  return typeof random?.randomUUID === 'function' ? random.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

/** What a refused press means for the card, and whether the server answered at all. */
function problemOf(err: unknown, step: Step): { problem: ActionProblem; action: ProposedAction | null; answered: boolean } {
  if (isApiError(err)) {
    const data = (err.data && typeof err.data === 'object' ? err.data : {}) as { conflicts?: ActionConflict[]; action?: ProposedAction }
    return {
      problem: { code: err.code || 'FAILED', message: err.message, conflicts: Array.isArray(data.conflicts) ? data.conflicts : [] },
      action: data.action ?? null,
      answered: true,
    }
  }
  const message = step === 'dismiss'
    ? "SchoolMule couldn't be reached. Check your connection and try again."
    : `SchoolMule couldn't be reached. Press ${step === 'apply' ? 'Save' : 'Undo'} again: it won't be done twice.`
  return { problem: { code: 'offline', message, conflicts: [] }, action: null, answered: false }
}

let running: AbortController | null = null
let nextId = 0

// Bringing a stored conversation back can be slow. Anything that changes what
// the panel shows (a new conversation, a send, another person, a delete, a
// newer open) moves the generation on, and a load that finishes after that is
// dropped instead of putting the old conversation back. `loading` is the
// conversation being brought back, so opening the panel twice loads it once.
let generation = 0
let loading: string | null = null
const moveOn = () => {
  generation += 1
  loading = null
}
const localId = () => `local-${Date.now().toString(36)}-${(nextId += 1)}`

/** An image picked in the composer: uploading, ready to send, or refused. */
export type DraftAttachment = {
  localId: string
  name: string
  /** What the composer and the sent bubble show (a local preview). */
  previewUrl: string | null
  status: 'uploading' | 'ready' | 'failed'
  /** The server's id once uploaded. */
  id: string | null
  error: string | null
}

const MAX_ATTACHMENTS = 3

type MuleyStore = {
  /** Whose panel this is ("userId:VIEW"): the conversation and the draft are theirs only. */
  owner: string | null
  open: boolean
  view: 'chat' | 'history'
  draft: string
  /** Images picked for the next message. */
  attachments: DraftAttachment[]
  config: MuleyConfig
  thread: ThreadState
  conversations: ConversationStub[] | null
  /** The last message sent, for Retry. */
  lastSent: TurnBody | null
  /** Why pressing Continue on the AI notice didn't go through. */
  noticeProblem: string | null
  /** That it is because the school's AI is off: a plain notice. */
  noticePaused: boolean

  claim: (owner: string | null) => void
  loadConfig: () => Promise<void>
  /** The person pressed Continue on the AI notice they were shown (its version). */
  acceptNotice: (version: number) => Promise<void>
  setOpen: (open: boolean) => void
  setView: (view: 'chat' | 'history') => void
  setDraft: (draft: string) => void
  /** Upload an image picked in the composer, to send with the next message. */
  attach: (source: AttachmentSource, meta: { name: string; previewUrl: string | null }) => Promise<void>
  removeAttachment: (localId: string) => void
  send: (text: string, extra?: { choice?: { ref: string | null }; choicesId?: string; optionId?: string; pageContext?: TurnBody['pageContext']; /** Retry: the message sent before, with its images. */ again?: TurnBody }) => Promise<void>
  retry: () => Promise<void>
  stop: () => void
  newConversation: () => void
  openConversation: (id: string) => Promise<void>
  loadConversations: () => Promise<void>
  deleteConversation: (id: string) => Promise<void>
  /** Save the prepared change the person was shown. */
  applyAction: (id: string) => Promise<void>
  /** Put a saved change back as it was. */
  undoAction: (id: string) => Promise<void>
  /** The person doesn't want a prepared change. */
  dismissAction: (id: string) => Promise<void>
  reset: () => void
}

const FRESH = { open: false, view: 'chat' as const, draft: '', attachments: [] as DraftAttachment[], thread: EMPTY_THREAD, conversations: null, lastSent: null, noticeProblem: null, noticePaused: false }

export const useMuleyStore = create<MuleyStore>()(
  persist(
    (set, get) => {
      const dispatch = (event: StreamEvent | Parameters<typeof muleyReducer>[1]) => set((state) => ({ thread: muleyReducer(state.thread, event) }))

      const press = async (id: string, step: Step, call: (key: string) => Promise<ProposedAction>) => {
        dispatch({ t: 'local:action-busy', id, busy: step })
        const slot = `${id}:${step}`
        const key = pressKeys.get(slot) ?? newKey()
        pressKeys.set(slot, key)
        try {
          const action = await call(key)
          pressKeys.delete(slot)
          dispatch({ t: 'local:action-settled', id, action, problem: null })
          if (step !== 'dismiss') announceDataChange(action.topics)
        } catch (err) {
          const { problem, action, answered } = problemOf(err, step)
          if (answered) pressKeys.delete(slot)
          dispatch({ t: 'local:action-settled', id, action, problem })
        }
      }
      const entryOf = (id: string) => get().thread.actions?.[id]
      /** The notice is waiting: Muley takes no question, image or recording until Continue. */
      const noticeWaiting = () => {
        const { config } = get()
        return config.status === 'ready' && Boolean(config.notice) && !config.notice?.accepted
      }
      const setNotice = (notice: { version: number; accepted: boolean }) =>
        set((state) => (state.config.status === 'ready' ? { config: { ...state.config, notice } } : {}))

      return {
        owner: null,
        config: { status: 'unknown' },
        ...FRESH,

        claim: (owner) => {
          if (get().owner === owner) return
          running?.abort()
          moveOn()
          set({ owner, config: { status: 'unknown' }, ...FRESH })
        },

        loadConfig: async () => {
          try {
            const settings = await client.getMuleySettings()
            set({
              config: {
                status: 'ready',
                enabled: Boolean(settings.enabled),
                maxMessageLength: settings.maxMessageLength,
                writes: Boolean(settings.capabilities?.writes),
                ...(settings.notice && { notice: { version: settings.notice.version, accepted: Boolean(settings.notice.accepted) } }),
              },
            })
          } catch {
            set({ config: { status: 'ready', enabled: false } })
          }
        },

        acceptNotice: async (version) => {
          set({ noticeProblem: null, noticePaused: false })
          try {
            setNotice(await client.acceptNotice(version))
          } catch (err) {
            set({
              noticeProblem: err instanceof Error && err.message ? err.message : "Muley couldn't be reached. Check your connection and try again.",
              noticePaused: isApiError(err) && saysSchoolIsPaused(err.code),
            })
            // A newer notice than the one shown: read which one is current now.
            if (isApiError(err) && err.status === 409) await get().loadConfig()
          }
        },

        setOpen: (open) => {
          set({ open })
          const { thread } = get()
          // Reopened after a reload: bring the conversation back from the server (once, however often the panel is told it is open).
          if (open && thread.conversationId && thread.messages.length === 0 && loading !== thread.conversationId) void get().openConversation(thread.conversationId)
        },
        setView: (view) => {
          set({ view })
          if (view === 'history') void get().loadConversations()
        },
        setDraft: (draft) => set({ draft }),

        attach: async (source, meta) => {
          if (get().attachments.length >= MAX_ATTACHMENTS) return
          const id = localId()
          const update = (change: Partial<DraftAttachment>) =>
            set((state) => ({ attachments: state.attachments.map((a) => (a.localId === id ? { ...a, ...change } : a)) }))
          set((state) => ({ attachments: [...state.attachments, { localId: id, name: meta.name, previewUrl: meta.previewUrl, status: 'uploading', id: null, error: null }] }))
          try {
            const uploaded = await client.uploadAttachment(source)
            update({ status: 'ready', id: uploaded.id, name: uploaded.name })
          } catch (err) {
            update({ status: 'failed', error: err instanceof Error && err.message ? err.message : "The image couldn't be uploaded." })
          }
        },
        removeAttachment: (id) => set((state) => ({ attachments: state.attachments.filter((a) => a.localId !== id) })),

        send: async (text, extra = {}) => {
          // A tapped option never carries the images waiting in the composer; a typed message does.
          const withFiles = !extra.choice && !extra.again
          const files = withFiles ? get().attachments : []
          if (files.some((a) => a.status === 'uploading')) return // Send waits until they are up
          const ready = files.filter((a) => a.status === 'ready' && a.id)
          const message = text.trim() || (ready.length > 0 ? (ready.length === 1 ? 'I attached an image.' : 'I attached some images.') : '')
          if (!message || get().thread.status === 'streaming' || noticeWaiting()) return
          const body: TurnBody = {
            message,
            conversationId: get().thread.conversationId,
            choice: extra.choice ?? null,
            pageContext: extra.pageContext ?? null,
            ...(ready.length > 0 && { attachments: ready.map((a) => ({ id: a.id as string, name: a.name })) }),
            ...(extra.again && extra.again.attachments && { attachments: extra.again.attachments }),
          }
          moveOn() // a conversation still loading would wipe this message
          if (extra.choicesId && extra.optionId) dispatch({ t: 'local:picked', choicesId: extra.choicesId, optionId: extra.optionId })
          dispatch({ t: 'local:sent', id: localId(), text: message, attachments: ready.map((a) => ({ name: a.name, previewUrl: a.previewUrl })) })
          set({ draft: extra.choice ? get().draft : '', lastSent: body, view: 'chat', ...(withFiles && { attachments: [] }) })

          const controller = new AbortController()
          running = controller
          let ended = false
          try {
            await client.streamTurn(body, (event) => {
              if (event.t === 'done') ended = true
              dispatch(event)
            }, { signal: controller.signal })
            if (!ended) dispatch({ t: 'local:failed', error: { code: 'interrupted', message: 'The connection dropped before Muley finished.', retryable: true } })
          } catch (err) {
            if (controller.signal.aborted && running !== controller) return // replaced or reset
            if (controller.signal.aborted) {
              dispatch({ t: 'done', reason: 'aborted' })
            } else if (err instanceof TurnRefused) {
              dispatch({ t: 'local:failed', error: { code: err.code, message: err.message, retryable: err.status >= 500 || err.status === 409 } })
              // The server wants the notice read first (a new version, or read on no device yet): show it again.
              if (err.code === 'NOTICE_REQUIRED') {
                const { config } = get()
                if (config.status === 'ready') setNotice({ version: config.notice?.version ?? 0, accepted: false })
              }
            } else {
              dispatch({ t: 'local:failed', error: { code: 'offline', message: "Muley couldn't be reached. Check your connection and try again.", retryable: true } })
            }
          } finally {
            if (running === controller) running = null
          }
        },

        retry: async () => {
          const last = get().lastSent
          if (!last) return
          set((state) => {
            // Take the failed exchange back off the screen; it is sent again.
            const messages = [...state.thread.messages]
            if (messages[messages.length - 1]?.role === 'assistant') messages.pop()
            if (messages[messages.length - 1]?.role === 'user') messages.pop()
            return { thread: { ...state.thread, messages, error: null } }
          })
          await get().send(last.message, { choice: last.choice ?? undefined, pageContext: last.pageContext, again: last })
        },

        stop: () => running?.abort(),

        newConversation: () => {
          running?.abort()
          moveOn()
          set({ thread: EMPTY_THREAD, view: 'chat', draft: '', attachments: [], lastSent: null })
        },

        openConversation: async (id) => {
          running?.abort()
          moveOn()
          const mine = generation
          loading = id
          set({ view: 'chat' })
          try {
            const stored = await client.getConversation(id)
            if (mine !== generation) return // the person moved on while it loaded
            dispatch({ t: 'local:loaded', conversationId: stored.id, messages: stored.messages, actions: stored.actions })
          } catch {
            if (mine !== generation) return
            // Deleted elsewhere, or not this person's: start afresh.
            set({ thread: EMPTY_THREAD })
          } finally {
            if (mine === generation) loading = null
          }
        },

        loadConversations: async () => {
          try {
            set({ conversations: await client.listConversations() })
          } catch {
            set({ conversations: [] })
          }
        },

        deleteConversation: async (id) => {
          await client.deleteConversation(id)
          // A load of the one deleted (or of the one on screen) never comes back.
          if (loading === id || get().thread.conversationId === id) moveOn()
          set((state) => ({
            conversations: (state.conversations || []).filter((c) => c.id !== id),
            thread: state.thread.conversationId === id ? EMPTY_THREAD : state.thread,
          }))
        },

        applyAction: async (id) => {
          const entry = entryOf(id)
          if (!entry || entry.busy || entry.action.status !== 'pending') return
          await press(id, 'apply', (key) => client.applyAction(id, entry.action.hash, key))
        },

        undoAction: async (id) => {
          const entry = entryOf(id)
          if (!entry || entry.busy || entry.action.status !== 'applied' || !entry.action.canUndo) return
          await press(id, 'undo', (key) => client.undoAction(id, key))
        },

        dismissAction: async (id) => {
          const entry = entryOf(id)
          if (!entry || entry.busy || entry.action.status !== 'pending') return
          await press(id, 'dismiss', () => client.dismissAction(id))
        },

        reset: () => {
          running?.abort()
          moveOn()
          set({ owner: null, config: { status: 'unknown' }, ...FRESH })
        },
      }
    },
    {
      name: 'muley-panel',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (state) => ({ owner: state.owner, open: state.open, draft: state.draft, thread: { ...EMPTY_THREAD, conversationId: state.thread.conversationId } }),
      // A tab saved by an older version has a thread without some fields: fill them in.
      merge: (persisted, current) => {
        const saved = (persisted && typeof persisted === 'object' ? persisted : {}) as Partial<MuleyStore>
        return { ...current, ...saved, thread: { ...EMPTY_THREAD, ...(saved.thread || {}) } }
      },
    },
  ),
)
