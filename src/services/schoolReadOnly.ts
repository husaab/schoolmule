// services/schoolReadOnly.ts
// What a 402 SCHOOL_READ_ONLY means for the signed-in person: their school may
// look but not change anything for now. They stay signed in. The session is
// read again so the line above every page says so (components/billing/
// SchoolNotice); until that line is up, one notice does. After that the page
// that tried to save says what it always says when a save fails.
//
// Several requests usually fail together, and pages save things nobody pressed
// (a message marked read), so this runs at most once per window.
// The app copies this file: name no price and no way to pay here.

import { refreshSession } from './sessionSync'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'

export const READ_ONLY_MESSAGE = "SchoolMule is read-only for your school right now. Changes aren't saved."

const WINDOW_MS = 10_000
let lastHandledAt: number | null = null

export const handleSchoolReadOnly = async (sentToken: string | null, now: number = Date.now()): Promise<void> => {
  // Refused for a session that has since ended or changed.
  if (sentToken && localStorage.getItem('auth_token') !== sentToken) return
  if (lastHandledAt !== null && now - lastHandledAt < WINDOW_MS) return
  lastHandledAt = now

  if (useUserStore.getState().user.schoolBilling?.state !== 'read_only') {
    useNotificationStore.getState().showNotification(READ_ONLY_MESSAGE, 'info')
  }
  await refreshSession()
}

/** Tests only: forget the last refusal. */
export const resetSchoolReadOnly = (): void => {
  lastHandledAt = null
}
