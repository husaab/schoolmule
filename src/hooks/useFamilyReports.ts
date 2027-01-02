'use client'

// What a parent's pages know about reporting absences: whether the school
// takes reports here, its reasons, and the reports there are. Null until known,
// and for a past school year: a report is always about the children's year now.

import { useCallback, useEffect, useState } from 'react'
import { getMyAbsenceReports } from '@/services/parentPortalService'
import type { FamilyReports } from '@/services/types/attendance'
import { useSelectedYear } from '@/store/useSchoolYearStore'
import { useUserStore } from '@/store/useUserStore'

export function useFamilyReports(): { info: FamilyReports | null; reload: () => void } {
  const userId = useUserStore((s) => s.user.id)
  const thisYear = useSelectedYear()?.isActive !== false
  const [info, setInfo] = useState<FamilyReports | null>(null)
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    // A school that can't answer simply has no button here; the rest of the page doesn't depend on it.
    getMyAbsenceReports().then((fresh) => !cancelled && setInfo(fresh), () => {})
    return () => {
      cancelled = true
    }
  }, [userId, round])
  const reload = useCallback(() => setRound((n) => n + 1), [])
  // A page left open overnight: read again on coming back, or "today" is still yesterday.
  useEffect(() => {
    const back = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [reload])
  return { info: thisYear && info?.enabled ? info : null, reload }
}
