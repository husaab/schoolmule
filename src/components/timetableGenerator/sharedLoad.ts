// /timetable/:token opening a shared timetable: what the page shows from the backend's answer.
// "Not found" only when the backend says the link is gone (or answers something that isn't a
// timetable). A 429 is busy and a dropped connection or a server error "couldn't open": the link
// may be fine, so the page offers Try again. No React and no DOM.

import { ApiError } from '@/services/apiClient'
import { sharedFrom, type SharedTimetable } from '@/lib/timetable/flow'
import * as tt from '@/services/timetableService'

export type SharedLoad =
  | { state: 'ready'; shared: SharedTimetable }
  | { state: 'missing' }
  /** Too many opened it at once (a 429): `message` is the backend's words, when it sent some. */
  | { state: 'busy'; message?: string }
  | { state: 'offline' }

/** A 4xx other than a 429 is a verdict on the link; anything else says nothing about it. */
const isVerdict = (err: unknown) => err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429

export async function loadShared(token: string, get: (token: string) => Promise<unknown> = tt.getShared): Promise<SharedLoad> {
  try {
    const out = await get(token)
    if (tt.isRateLimited(out)) return out.message ? { state: 'busy', message: out.message } : { state: 'busy' }
    const shared = sharedFrom(out)
    return shared ? { state: 'ready', shared } : { state: 'missing' }
  } catch (err) {
    return isVerdict(err) ? { state: 'missing' } : { state: 'offline' }
  }
}
