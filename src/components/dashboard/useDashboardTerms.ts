'use client'

// Resolves what is on now as term ids (useUserStore only holds the term's
// name), each with the term that came before it, so the dashboard can ask
// analytics for a term-over-term delta without the user picking anything.
// Usually one; two where the high school has terms of its own
// (lib/dashboardTerms).

import { useEffect, useMemo, useState } from 'react'
import { termsNow, type TermNow } from '@/lib/dashboardTerms'
import { getTermsBySchool } from '@/services/termService'
import type { TermPayload } from '@/services/types/term'

export interface DashboardTerms {
  /** The school's own first; empty without terms. */
  now: TermNow[]
  loading: boolean
}

export function useDashboardTerms(
  school: string | null,
  selectedYearId: string | null
): DashboardTerms {
  const [terms, setTerms] = useState<TermPayload[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!school) return
    let cancelled = false
    setLoading(true)
    getTermsBySchool(school)
      .then((res) => {
        if (!cancelled) setTerms(res.status === 'success' ? res.data : [])
      })
      .catch((err) => {
        console.error(err)
        if (!cancelled) setTerms([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [school, selectedYearId]) // the year header scopes which terms come back

  return useMemo(() => ({ now: termsNow(terms), loading }), [terms, loading])
}
