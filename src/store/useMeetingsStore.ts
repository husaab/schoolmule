import { create } from 'zustand'
import { getMyMeetings, getParentMeetings, listMeetingEvents } from '@/services/meetingsService'
import type { MeetingEventSummary, ParentMeetingEvent, TeacherMeetingEvent } from '@/services/types/meetings'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useUserStore } from '@/store/useUserStore'

// Parent–teacher meetings, shared by the sidebar (the Meetings / My Meetings
// link shows only while there is something to book or meet) and the pages, so
// a page load makes one request. Parents get the open events of their
// children's teachers; staff get the events they meet families in. The
// office (whoever can open Admin Panel → Parent–Teacher Meetings) also gets
// the school's events, for its own Meetings link.

/** A page opening reuses a load this recent (usually the sidebar's) instead of asking again. */
export const MEETINGS_FRESH_MS = 30_000

/** Whose meetings these are: the account and its view, so another sign-in or a view switch reloads. */
const viewer = (): { key: string; role: string } | null => {
  const user = useUserStore.getState().user
  return user?.role ? { key: `${user.id}:${user.role}`, role: user.role } : null
}

interface MeetingsState {
  parentEvents: ParentMeetingEvent[]
  teacherEvents: TeacherMeetingEvent[]
  loading: boolean
  loaded: boolean
  error: string | null
  /** The account and view the data was loaded for ("userId:ROLE"; another sign-in or a view switch reloads). */
  loadedFor: string | null
  /** When the last load succeeded (ms since epoch; 0 = never), and for which school year. */
  loadedAt: number
  loadedYear: string | null
  inFlight: Promise<void> | null
  load: (force?: boolean) => Promise<void>
  /** A page opening (see MEETINGS_FRESH_MS); same account, view and school year only. */
  loadIfStale: () => Promise<void>
  setParentEvent: (event: ParentMeetingEvent) => void
  setTeacherEvent: (event: TeacherMeetingEvent) => void
  /** The school's events, for the office (GET /meetings/events). */
  officeEvents: MeetingEventSummary[]
  officeLoaded: boolean
  loadOffice: (force?: boolean) => Promise<void>
  clear: () => void
}

export const useMeetingsStore = create<MeetingsState>((set, get) => ({
  parentEvents: [],
  teacherEvents: [],
  loading: false,
  loaded: false,
  error: null,
  loadedFor: null,
  loadedAt: 0,
  loadedYear: null,
  inFlight: null,
  officeEvents: [],
  officeLoaded: false,

  load: async (force = false) => {
    const who = viewer()
    if (!who || who.role === 'STUDENT') return
    const { role, key } = who
    const { loaded, inFlight, loadedFor } = get()
    if (inFlight) return inFlight
    if (loaded && !force && loadedFor === key) return

    set({ loading: true, error: null })
    const year = useSchoolYearStore.getState().selectedYearId
    const request = (role === 'PARENT'
      ? getParentMeetings().then((res) => set({ parentEvents: res.data.events, teacherEvents: [] }))
      : getMyMeetings().then((res) => set({ teacherEvents: res.data.events, parentEvents: [] })))
      .then(() => set({ loaded: true, loadedFor: key, loadedAt: Date.now(), loadedYear: year }))
      // A failed load is never fresh, so the next page open tries again.
      .catch((err: unknown) => set({ error: err instanceof Error ? err.message : 'Could not load the meetings', loaded: true, loadedFor: key, loadedAt: 0 }))
      .finally(() => set({ loading: false, inFlight: null }))
    set({ inFlight: request })
    return request
  },

  loadIfStale: () => {
    const { loaded, loadedFor, loadedAt, loadedYear } = get()
    const fresh = loaded && loadedFor === viewer()?.key
      && loadedYear === useSchoolYearStore.getState().selectedYearId
      && Date.now() - loadedAt < MEETINGS_FRESH_MS
    return get().load(!fresh)
  },

  setParentEvent: (event) =>
    set((s) => ({ parentEvents: s.parentEvents.map((e) => (e.eventId === event.eventId ? event : e)) })),

  setTeacherEvent: (event) =>
    set((s) => ({ teacherEvents: s.teacherEvents.map((e) => (e.eventId === event.eventId ? event : e)) })),

  loadOffice: async (force = false) => {
    if (get().officeLoaded && !force) return
    try {
      const res = await listMeetingEvents()
      set({ officeEvents: res.data.events, officeLoaded: true })
    } catch {
      set({ officeEvents: [], officeLoaded: true })
    }
  },

  clear: () => set({
    parentEvents: [], teacherEvents: [], loaded: false, loadedFor: null, loadedAt: 0, loadedYear: null, error: null, inFlight: null, officeEvents: [], officeLoaded: false,
  }),
}))

/** Today in Toronto, 'YYYY-MM-DD' (meeting days are Toronto dates). */
export const torontoToday = (now = new Date()): string => now.toLocaleDateString('en-CA', { timeZone: 'America/Toronto' })

/** The office's events with days still ahead (or none yet): the sidebar shows Meetings while there's one. */
export const currentOfficeEvents = (events: MeetingEventSummary[], today = torontoToday()): MeetingEventSummary[] =>
  events.filter((e) => !e.lastDay || e.lastDay >= today)

/** Where the office's Meetings link goes: straight to the one event, else the list. */
export const officeMeetingsHref = (events: MeetingEventSummary[]): string =>
  events.length === 1 ? `/admin-panel/parent-teacher-meetings/${events[0].eventId}` : '/admin-panel/parent-teacher-meetings'

/** Meetings a teacher still has ahead (the sidebar's My Meetings count). */
export const upcomingMeetingCount = (events: TeacherMeetingEvent[]): number =>
  events.reduce((n, e) => n + e.days.reduce((m, d) => m + d.slots.filter((s) => s.booking && !s.past).length, 0), 0)
