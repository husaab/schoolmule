'use client'

// Saving the signed-in person's password: what they typed, what stops it, and
// the emailed link offered when their sign-in is too old to set a first one.
// Settings' card and Get started's dialog both use it (rules and words:
// lib/passwordSettings).

import { useState } from 'react'
import { isApiError } from '@/services/apiClient'
import { requestPasswordReset } from '@/services/passwordService'
import { updatePassword } from '@/services/userService'
import { passwordDraftError, passwordSaveFailure, passwordSetText, type PasswordDraft, type PasswordMode } from '@/lib/passwordSettings'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'

const BLANK: PasswordDraft = { oldPassword: '', newPassword: '', confirmPassword: '' }

export function usePasswordForm(mode: PasswordMode, onSaved?: () => void) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [draft, setDraft] = useState(BLANK)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Offer the emailed link beside the error. */
  const [offerLink, setOfferLink] = useState(false)
  const [sendingLink, setSendingLink] = useState(false)

  const save = async () => {
    const problem = passwordDraftError(mode, draft)
    setError(problem)
    setOfferLink(false)
    const { user } = useUserStore.getState()
    if (problem || !user.id) return
    setSaving(true)
    try {
      const { oldPassword, newPassword } = draft
      await updatePassword(String(user.id), mode === 'change' ? { oldPassword, newPassword } : { newPassword })
      const store = useUserStore.getState()
      store.setUser({ ...store.user, hasPassword: true })
      setDraft(BLANK)
      showNotification(mode === 'set' ? passwordSetText(user.email) : 'Password changed', 'success')
      onSaved?.()
    } catch (err) {
      const failure = passwordSaveFailure(err)
      setError(failure.message)
      setOfferLink(failure.reauth)
    } finally {
      setSaving(false)
    }
  }

  const emailLink = async () => {
    const { email } = useUserStore.getState().user
    if (!email) return
    setSendingLink(true)
    try {
      await requestPasswordReset(email)
      setError(null)
      setOfferLink(false)
      showNotification(`We emailed a link to ${email}. Open it to choose your password.`, 'success', 8000)
    } catch (err) {
      setError(isApiError(err) && err.status < 500 && err.message ? err.message : "We couldn't send the email right now. Try again in a few minutes.")
    } finally {
      setSendingLink(false)
    }
  }

  return { draft, change: (patch: Partial<PasswordDraft>) => setDraft((d) => ({ ...d, ...patch })), saving, error, offerLink, sendingLink, save, emailLink }
}
