// src/hooks/useSignupSchools.ts
// The signup directory for the /signup pages (store/useSchoolDirectoryStore).

import { useEffect } from 'react'
import { useSchoolDirectoryStore } from '@/store/useSchoolDirectoryStore'
import { findSignupSchoolBySlug, type SignupSchool } from '@/lib/schoolUtils'

/** Every school on the directory, in order; `settled` once the live list is in (or failed). */
export function useSignupSchools(): { schools: SignupSchool[]; settled: boolean } {
  const schools = useSchoolDirectoryStore(s => s.schools)
  const status = useSchoolDirectoryStore(s => s.status)
  const load = useSchoolDirectoryStore(s => s.load)
  useEffect(() => { void load() }, [load])
  return { schools, settled: status === 'live' || status === 'fallback' }
}

/**
 * The school a /signup/<slug> link names. `pending` while a school not built
 * into this release may still arrive with the live list: show nothing yet,
 * rather than "school not found" for a school added since.
 */
export function useSignupSchool(slug: string): { school: SignupSchool | null; pending: boolean } {
  const { schools, settled } = useSignupSchools()
  const school = findSignupSchoolBySlug(slug, schools)
  return { school, pending: !school && !settled }
}
