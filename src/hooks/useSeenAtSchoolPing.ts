// Tells the server "SchoolMule is open here", so a staff member on the
// school network is noted as seen at school (history only; never a
// check-in). Web: on the first click or key press after the page opens, then
// at most every SEEN_PING_EVERY_MS while they keep using it. Never a timer of
// its own, so an idle tab says nothing. The app's copy pings when the app
// comes to the front instead.

import { useEffect } from 'react'
import { pingSeenAtSchool } from '@/services/staffCheckInService'
import { SEEN_PING_EVERY_MS } from '@/lib/staffCheckIn'

let lastPing = 0

export function useSeenAtSchoolPing(enabled: boolean) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    const ping = () => {
      const now = Date.now()
      if (now - lastPing < SEEN_PING_EVERY_MS) return
      lastPing = now
      pingSeenAtSchool().catch(() => {})
    }
    window.addEventListener('pointerdown', ping, { passive: true })
    window.addEventListener('keydown', ping)
    return () => {
      window.removeEventListener('pointerdown', ping)
      window.removeEventListener('keydown', ping)
    }
  }, [enabled])
}
