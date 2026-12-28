// src/hooks/useSchoolYears.ts
// The school's years and the one being viewed, for the sidebar's school menu.
// The list is asked for again on mount: what is remembered may be old, or a
// year was made in another session.
'use client'

import { useEffect } from 'react'
import { can } from '@/lib/permissions'
import { getSchoolYears } from '@/services/schoolYearService'
import { useSchoolYearStore, useSelectedYear, useYearStoreHydrated } from '@/store/useSchoolYearStore'
import { useUserStore } from '@/store/useUserStore'

export function useSchoolYears() {
  const ready = useYearStoreHydrated()
  const school = useUserStore((s) => s.user?.school)
  const years = useSchoolYearStore((s) => s.years)
  const setYears = useSchoolYearStore((s) => s.setYears)
  const selectYear = useSchoolYearStore((s) => s.selectYear)
  const selected = useSelectedYear()

  useEffect(() => {
    if (!ready || !school) return
    getSchoolYears()
      .then((res) => { if (res.status === 'success') setYears(res.data) })
      .catch(() => { /* keep whatever is remembered */ })
  }, [ready, school, setYears])

  return { years: ready ? years : [], selected: ready ? selected : null, selectYear }
}

/**
 * Said while a year that isn't the current one is open: "Viewing 2025–2026"
 * and what that means. Changing a past year needs school setup and an admin
 * account; the API refuses everyone else, so theirs says read-only. Null in
 * the current year.
 */
export function usePastYear(): { label: string; note: string } | null {
  const ready = useYearStoreHydrated()
  const user = useUserStore((s) => s.user)
  const selected = useSelectedYear()
  if (!ready || !selected || selected.isActive) return null
  const note = user?.role === 'ADMIN' && can(user, 'school_setup') ? 'edits apply to that year' : user?.role === 'PARENT' ? '' : 'read-only'
  return { label: `Viewing ${selected.label}`, note }
}
