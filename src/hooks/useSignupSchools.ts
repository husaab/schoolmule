// src/hooks/useSignupSchools.ts
// The signup directory for the /signup pages (store/useSchoolDirectoryStore).

import { useEffect, useState } from 'react'
import { directorySettled, schoolForSlug, schoolsForSearch, searchTerm, useSchoolDirectoryStore } from '@/store/useSchoolDirectoryStore'
import type { SignupSchool } from '@/lib/schoolUtils'

/** Every school on the directory, in order; `settled` once the live list is in (or failed). */
export function useSignupSchools(): { schools: SignupSchool[]; settled: boolean } {
  const schools = useSchoolDirectoryStore(s => s.schools)
  const settled = useSchoolDirectoryStore(directorySettled)
  const load = useSchoolDirectoryStore(s => s.load)
  useEffect(() => { void load() }, [load])
  return { schools, settled }
}

/**
 * The school a /signup/<slug> link names. A school that isn't on the
 * directory (made on /start) is asked for by its link once the list has
 * settled, failed or not, and again each time a page opens with a link that led
 * nowhere. `pending` until then: show nothing yet, rather than "school not
 * found". `failed` when the link couldn't be checked: say so, and offer `retry`.
 */
export function useSignupSchool(slug: string): { school: SignupSchool | null; pending: boolean; failed: boolean; retry: () => Promise<void> } {
  const { schools, settled } = useSignupSchools()
  const status = useSchoolDirectoryStore(s => s.status)
  const linked = useSchoolDirectoryStore(s => s.linked)
  const resolveLink = useSchoolDirectoryStore(s => s.resolveLink)
  const answer = schoolForSlug({ schools, status, linked }, slug)
  const unknown = !answer.school
  useEffect(() => {
    if (settled && unknown) void resolveLink(slug)
  }, [settled, unknown, slug, resolveLink])
  return { ...answer, retry: () => resolveLink(slug) }
}

/** How long a pause in typing counts as done. */
const SEARCH_PAUSE_MS = 300

/**
 * What a search on /signup shows. The directory answers at once; from three
 * letters on the server is asked too, for schools that aren't on it. Typing on
 * cancels the question before. `failed` when it couldn't be asked: say so, and
 * offer `retry`.
 */
export function useSchoolSearch(query: string): { schools: SignupSchool[]; searching: boolean; failed: boolean; retry: () => void } {
  const { schools } = useSignupSchools()
  const search = useSchoolDirectoryStore(s => s.search)
  const searchFor = useSchoolDirectoryStore(s => s.searchFor)
  const [tries, setTries] = useState(0)
  const q = searchTerm(query)

  useEffect(() => {
    if (!q) return
    const cancel = new AbortController()
    const timer = setTimeout(() => void searchFor(q, cancel.signal), SEARCH_PAUSE_MS)
    return () => {
      clearTimeout(timer)
      cancel.abort()
    }
  }, [q, tries, searchFor])

  return { ...schoolsForSearch({ schools, search }, query), retry: () => setTries(n => n + 1) }
}
