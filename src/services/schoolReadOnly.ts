// services/schoolReadOnly.ts
// What a 402 SCHOOL_READ_ONLY means for the signed-in person: their school may
// look but not change anything for now. They stay signed in. The session is
// read again so the line above every page says so (components/billing/
// SchoolNotice); until that line is up, one notice does. The page that tried to
// save usually shows the failure's message as well: it is the same sentence
// (lib/readOnly), and the notification store shows it once.
//
// Several requests usually fail together, and pages save things nobody pressed
// (a message marked read), so this runs at most once per window.

import { READ_ONLY_MESSAGE } from '@/lib/readOnly'
import { refreshSession } from './sessionSync'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'

const WINDOW_MS = 10_000
let lastHandledAt: number | null = null
let lastSavedAt: number | null = null

/** A refusal and a save can land together: they share one look at the session. */
let reading: Promise<void> | null = null
const readSessionOnce = (): Promise<void> => {
  reading ??= refreshSession().finally(() => { reading = null })
  return reading
}

export const handleSchoolReadOnly = async (sentToken: string | null, now: number = Date.now()): Promise<void> => {
  // Refused for a session that has since ended or changed.
  if (sentToken && localStorage.getItem('auth_token') !== sentToken) return
  if (lastHandledAt !== null && now - lastHandledAt < WINDOW_MS) return
  lastHandledAt = now

  if (useUserStore.getState().user.schoolBilling?.state !== 'read_only') {
    useNotificationStore.getState().showNotification(READ_ONLY_MESSAGE, 'info')
  }
  await readSessionOnce()
}

/**
 * A save went through while the session says read-only (apiClient noteSaved):
 * the school has a plan again, or it was one of the few things that still save
 * there. One look at the session settles it, at most once per window.
 */
export const handleSavedWhileReadOnly = async (now: number = Date.now()): Promise<void> => {
  if (lastSavedAt !== null && now - lastSavedAt < WINDOW_MS) return
  lastSavedAt = now
  await readSessionOnce()
}

/** Tests only: forget the last refusal and the last save. */
export const resetSchoolReadOnly = (): void => {
  lastHandledAt = null
  lastSavedAt = null
  reading = null
}
