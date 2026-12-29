'use client'

// What the share card and the poster both need: the sign-up page's QR code,
// and telling the server once the page has been handed out.

import { useCallback, useEffect, useState } from 'react'
import { can } from '@/lib/permissions'
import { getSignupQr, markSignupShared } from '@/services/schoolSetupService'
import type { SignupQr } from '@/services/types/schoolSetup'
import { useImpersonationStore } from '@/store/useImpersonationStore'
import { useUserStore } from '@/store/useUserStore'

export function useSignupQr(): { qr: SignupQr | null; failed: boolean; retry: () => void } {
  const [qr, setQr] = useState<SignupQr | null>(null)
  const [failed, setFailed] = useState(false)
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let current = true
    getSignupQr().then(
      (answer) => { if (current) setQr(answer) },
      () => { if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [tries])
  const retry = useCallback(() => {
    setFailed(false)
    setTries((n) => n + 1)
  }, [])
  return { qr, failed, retry }
}

/**
 * Ticks "Share your sign-up page": call it on each copy, download and print.
 * Only someone who sets up the school may, and never from a preview; for
 * anyone else it does nothing, so handing out the link never shows a refusal.
 */
export function useNoteShared(onNoted?: () => void): () => void {
  const allowed = useUserStore((s) => can(s.user, 'school_setup'))
  const previewing = useImpersonationStore((s) => Boolean(s.session))
  return () => {
    if (!allowed || previewing) return
    // The link is already in their hands: a tick that didn't save can wait for the next one.
    markSignupShared().then(() => onNoted?.(), () => {})
  }
}
