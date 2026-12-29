// src/hooks/useSignupSchools.ts
// The signup directory for the /signup pages (store/useSchoolDirectoryStore).

import { useEffect, useState } from 'react'
import { directorySettled, schoolForSlug, useSchoolDirectoryStore } from '@/store/useSchoolDirectoryStore'
import { searchSchools } from '@/services/publicSchoolService'
import { searchSignupSchools, type SignupSchool } from '@/lib/schoolUtils'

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
 * settled, failed or not. `pending` until then: show nothing yet, rather than
 * "school not found".
 */
export function useSignupSchool(slug: string): { school: SignupSchool | null; pending: boolean } {
  const { schools, settled } = useSignupSchools()
  const status = useSchoolDirectoryStore(s => s.status)
  const linked = useSchoolDirectoryStore(s => s.linked)
  const resolveLink = useSchoolDirectoryStore(s => s.resolveLink)
  const answer = schoolForSlug({ schools, status, linked }, slug)
  const unknown = !answer.school
  useEffect(() => {
    if (settled && unknown) void resolveLink(slug)
  }, [settled, unknown, slug, resolveLink])
  return answer
}

/** Letters before the server is asked too, and how long a pause in typing counts as done. */
const SEARCH_MIN = 3
const SEARCH_MAX = 60
const SEARCH_PAUSE_MS = 300

/**
 * What a search on /signup shows. The directory answers at once; from three
 * letters on the server is asked too, for schools that aren't on it.
 * `searching` until that answer is in; if it can't be read, the directory's
 * matches are all there is.
 */
export function useSchoolSearch(query: string): { schools: SignupSchool[]; searching: boolean } {
  const { schools } = useSignupSchools()
  const [answer, setAnswer] = useState<{ q: string; found: SignupSchool[] }>({ q: '', found: [] })
  const q = query.trim().slice(0, SEARCH_MAX)
  const ask = q.length >= SEARCH_MIN

  useEffect(() => {
    if (!ask) return
    let current = true
    const keep = (found: SignupSchool[]) => { if (current) setAnswer({ q, found }) }
    const timer = setTimeout(() => { searchSchools(q).then(keep, () => keep([])) }, SEARCH_PAUSE_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [q, ask])

  return { schools: searchSignupSchools(schools, query, ask ? answer.found : []), searching: ask && answer.q !== q }
}
