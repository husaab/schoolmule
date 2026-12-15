// src/store/useStaffCheckInStore.ts
// The signed-in person's check-in today (GET /staff-check-in/today), shared
// by every place that shows it: the dashboard's prompt and card, and My
// Attendance. A tap or an absence answers with the new day, so one request
// updates them all. Kept per person: a different account starts over.

import { create } from 'zustand'
import { isApiError } from '@/services/apiClient'
import { getCheckInToday, markAbsentToday, tapCheckIn } from '@/services/staffCheckInService'
import type { CheckInDay } from '@/services/types/staffCheckIn'

export interface TapOutcome {
  ok: boolean
  /** What to tell the person: the server's sentence when it refused. */
  message: string
}

interface StaffCheckInState {
  userId: string | null
  day: CheckInDay | null
  loading: boolean
  error: string | null
  busy: boolean
  /** Read today (again, with `force`). */
  load: (userId: string, force?: boolean) => Promise<CheckInDay | null>
  tap: (action: 'in' | 'out') => Promise<TapOutcome>
  absent: (note?: string | null) => Promise<TapOutcome>
}

const messageOf = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

export const useStaffCheckInStore = create<StaffCheckInState>((set, get) => {
  /** Runs a tap; a refused one still brings back the day, with the refused try in it. */
  const run = async (send: () => Promise<CheckInDay>, done: string, fallback: string): Promise<TapOutcome> => {
    if (get().busy) return { ok: false, message: '' }
    set({ busy: true })
    try {
      const day = await send()
      set({ day, busy: false, error: null })
      return { ok: true, message: done }
    } catch (err) {
      const refusedDay = isApiError(err) && err.code === 'OFF_NETWORK' ? (err.data as CheckInDay | null) : null
      set({ busy: false, ...(refusedDay ? { day: refusedDay } : {}) })
      // Already in / not in: the screen was out of date. Catch up.
      if (isApiError(err) && err.status === 409 && get().userId) void get().load(get().userId!, true)
      return { ok: false, message: messageOf(err, fallback) }
    }
  }

  return {
    userId: null,
    day: null,
    loading: false,
    error: null,
    busy: false,
    load: async (userId, force = false) => {
      const state = get()
      if (state.userId !== userId) set({ userId, day: null, error: null })
      else if (!force && (state.day || state.loading)) return state.day
      set({ loading: true })
      try {
        const day = await getCheckInToday()
        if (get().userId === userId) set({ day, loading: false, error: null })
        return day
      } catch (err) {
        if (get().userId === userId) set({ loading: false, error: messageOf(err, 'Could not load your check-in') })
        return null
      }
    },
    tap: (action) =>
      run(() => tapCheckIn(action), action === 'in' ? "You're checked in" : "You're checked out", 'Could not check in'),
    absent: (note) => run(() => markAbsentToday(note), 'Marked absent today', 'Could not mark you absent'),
  }
})
