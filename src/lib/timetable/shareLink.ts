// "Share with staff" and "Stop sharing": the link each timetable has this visit, the "Turn this
// link off?" step and "Link turned off." (shareLinks), and the panel's steps with the backend in
// them (createShareFlow: busy, errors, a session that ended, and where the keyboard goes). No React
// and no DOM: the app copies this file.
//
// A link turned off is forgotten here, so the next Share asks the backend again, which makes a new
// link (the old one never works again).

export interface ShareLinks {
  /** The link made for each timetable this visit: Share again copies it, it doesn't make another. */
  links: Record<string, string>
  /** The timetable whose "Turn this link off?" is showing. */
  asking: string | null
  /** The timetable whose link was just turned off. */
  turnedOff: string | null
}

export type ShareLinkEvent =
  /** The backend made (or gave back) a link. */
  | { type: 'made'; scheduleId: string; url: string }
  /** Stop sharing: ask first. */
  | { type: 'stop'; scheduleId: string }
  /** Keep it. */
  | { type: 'keep' }
  /** Turn it off worked. */
  | { type: 'turnedOff'; scheduleId: string }
  /** The panel closed. */
  | { type: 'close' }

export const NO_LINKS: ShareLinks = { links: {}, asking: null, turnedOff: null }

export function shareLinks(state: ShareLinks, event: ShareLinkEvent): ShareLinks {
  switch (event.type) {
    case 'made':
      return { links: { ...state.links, [event.scheduleId]: event.url }, asking: null, turnedOff: null }
    case 'stop':
      return state.links[event.scheduleId] ? { ...state, asking: event.scheduleId, turnedOff: null } : state
    case 'keep':
      return state.asking === null ? state : { ...state, asking: null }
    case 'turnedOff': {
      const links = { ...state.links }
      delete links[event.scheduleId]
      return { links, asking: null, turnedOff: event.scheduleId }
    }
    case 'close':
      return state.asking === null && state.turnedOff === null ? state : { ...state, asking: null, turnedOff: null }
  }
}

/** What the panel shows for the timetable on screen. */
export function shareView(state: ShareLinks, scheduleId: string): { url: string | null; asking: boolean; turnedOff: boolean } {
  return {
    url: state.links[scheduleId] ?? null,
    asking: state.asking === scheduleId,
    turnedOff: state.turnedOff === scheduleId,
  }
}

// ─── The panel's steps with the backend in them ────────────────────────────

/** What share and unshare answer (the generator's Outcome). `expired`: the free workspace's session ended. */
export type ShareReply<T> = { ok: true; value: T } | { ok: false; message: string; expired?: true; rateLimited?: true }

export interface ShareFlowDeps {
  share: (scheduleId: string) => Promise<ShareReply<{ url: string }>>
  /** Without it there is no Stop sharing. */
  unshare?: (scheduleId: string) => Promise<ShareReply<unknown>>
  /** Puts the link on the clipboard; false when it couldn't. */
  copy: (url: string) => Promise<boolean>
  /** A link was made (the screen counts it). */
  onShared?: (scheduleId: string) => void
  /** The session ended: the screen asks for the email again. */
  onExpired?: (message: string) => void
  /** Said when the backend answered without a link. */
  failed: string
}

/** Where the keyboard goes after a step. `turn` changes every time, so the same place can be asked for twice. */
export type ShareFocus = { on: 'share' | 'keep' | 'stop' | 'close'; turn: number }

export interface ShareFlowState extends ShareLinks {
  open: boolean
  /** A request is out: nothing else starts, and the panel stays open until it answers. */
  busy: 'making' | 'stopping' | null
  copied: boolean
  error: string | null
  /** The error is a session that ended. */
  expired: boolean
  focus: ShareFocus | null
}

export type ShareSaid = 'asking' | 'making' | 'copied' | 'copyThis' | 'turnedOff' | null

export interface ShareFlowView {
  open: boolean
  url: string | null
  asking: boolean
  turnedOff: boolean
  busy: 'making' | 'stopping' | null
  copied: boolean
  error: string | null
  expired: boolean
  /** The line at the top of the panel: the question, then a link being made, then the link, then "Link turned off." */
  said: ShareSaid
}

/** The panel for the timetable on screen. */
export function shareFlowView(state: ShareFlowState, scheduleId: string): ShareFlowView {
  const { url, asking, turnedOff } = shareView(state, scheduleId)
  const said: ShareSaid = asking
    ? 'asking'
    : state.busy === 'making'
      ? 'making'
      : url
        ? state.copied ? 'copied' : 'copyThis'
        : turnedOff ? 'turnedOff' : null
  return { open: state.open, url, asking, turnedOff, busy: state.busy, copied: state.copied, error: state.error, expired: state.expired, said }
}

export interface ShareFlow {
  getState: () => ShareFlowState
  subscribe: (listener: () => void) => () => void
  /** Share with staff: makes the link the first time, copies it every time. */
  start: (scheduleId: string) => Promise<void>
  /** Stop sharing: asks first. */
  stop: (scheduleId: string) => void
  /** Keep it. */
  keep: () => void
  /** Turn it off. Pressed again while it waits, nothing more is sent. */
  turnOff: (scheduleId: string) => Promise<void>
  copyAgain: (scheduleId: string) => Promise<void>
  /** Close, Escape (`returnFocus`) or a click elsewhere. Ignored while a request is out. */
  close: (returnFocus: boolean) => void
  /** The screen's latest calls (its props), used from the next step on. */
  update: (deps: ShareFlowDeps) => void
}

export function createShareFlow(initial: ShareFlowDeps): ShareFlow {
  let deps = initial
  let state: ShareFlowState = { ...NO_LINKS, open: false, busy: null, copied: false, error: null, expired: false, focus: null }
  let turn = 0
  const listeners = new Set<() => void>()

  const set = (patch: Partial<ShareFlowState>) => {
    state = { ...state, ...patch }
    for (const listener of listeners) listener()
  }
  const step = (event: ShareLinkEvent, patch: Partial<ShareFlowState> = {}) => {
    const { links, asking, turnedOff } = shareLinks(state, event)
    set({ links, asking, turnedOff, ...patch })
  }
  const focus = (on: ShareFocus['on']): ShareFocus => ({ on, turn: ++turn })
  const fail = (out: { message: string; expired?: true }) => {
    set({ busy: null, error: out.message, expired: !!out.expired })
    if (out.expired) deps.onExpired?.(out.message)
  }
  const ask = async <T>(run: () => Promise<ShareReply<T>>): Promise<ShareReply<T>> => {
    try {
      return await run()
    } catch {
      return { ok: false, message: deps.failed }
    }
  }

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    start: async (scheduleId) => {
      if (state.busy) return
      const known = state.links[scheduleId]
      // A question left open, or "Link turned off.", goes.
      step({ type: 'close' }, { open: true, error: null, expired: false })
      if (known) {
        set({ copied: await deps.copy(known) })
        return
      }
      set({ busy: 'making', copied: false })
      const out = await ask(() => deps.share(scheduleId))
      if (!out.ok) return fail(out)
      if (!out.value?.url) return fail({ message: deps.failed })
      step({ type: 'made', scheduleId, url: out.value.url }, { busy: null })
      deps.onShared?.(scheduleId)
      set({ copied: await deps.copy(out.value.url) })
    },
    stop: (scheduleId) => {
      if (state.busy || !deps.unshare || !state.links[scheduleId]) return
      step({ type: 'stop', scheduleId }, { error: null, expired: false, focus: focus('keep') })
    },
    keep: () => {
      if (state.busy || state.asking === null) return
      step({ type: 'keep' }, { error: null, expired: false, focus: focus('stop') })
    },
    turnOff: async (scheduleId) => {
      const unshare = deps.unshare
      if (state.busy || !unshare || state.asking !== scheduleId) return
      set({ busy: 'stopping', error: null, expired: false })
      const out = await ask(() => unshare(scheduleId))
      if (!out.ok) return fail(out)
      step({ type: 'turnedOff', scheduleId }, { busy: null, copied: false, focus: focus('close') })
    },
    copyAgain: async (scheduleId) => {
      const url = state.links[scheduleId]
      if (url) set({ copied: await deps.copy(url) })
    },
    close: (returnFocus) => {
      if (state.busy || !state.open) return
      step({ type: 'close' }, { open: false, error: null, expired: false, ...(returnFocus ? { focus: focus('share') } : {}) })
    },
    update: (next) => {
      deps = next
    },
  }
}
