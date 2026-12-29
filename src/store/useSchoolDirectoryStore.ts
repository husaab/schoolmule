// src/store/useSchoolDirectoryStore.ts
// The /signup directory, read once per visit from GET /public/schools. Until
// it arrives (or when it can't be read) the list built into this release
// (SIGNUP_SCHOOLS) stands in, so the page never waits on an empty grid. A read
// gives up after DIRECTORY_TIMEOUT_MS, so a link to a school added since this
// release never waits forever; a failed read is tried again on the next page.
//
// A school made on /start isn't in the list. It is asked for by its own link
// (`linked`) or by a search (`search`). The server answers those for listed
// schools and schools made on /start only: one the owner has hidden stays
// hidden. A question that got no answer is `failed`, never "there is none".
// "There is none" is asked again each time a page opens with the link: the
// school may have been made, or resumed, since.

import { create } from 'zustand'
import { findSignupSchoolBySlug, searchSignupSchools, SIGNUP_SCHOOLS, type SignupSchool } from '@/lib/schoolUtils'
import { fetchSignupDirectory, findSchoolBySlug, searchSchools } from '@/services/publicSchoolService'

type DirectoryStatus = 'idle' | 'loading' | 'live' | 'fallback'

/** A `done` answer with no school means no school has that link. `retrying`: asked again after a failure. */
type LinkedSchool = { status: 'loading' | 'retrying' | 'done' | 'failed'; school: SignupSchool | null }

/** The newest search. `found` stays from the one before until its own answer is in. */
type SchoolSearch = { q: string; status: 'loading' | 'done' | 'failed'; found: SignupSchool[] }

interface SchoolDirectoryState {
  schools: SignupSchool[]
  status: DirectoryStatus
  /** Schools asked for by link, keyed by the link in small letters (a Map: a link can be any word, "constructor" too). */
  linked: ReadonlyMap<string, LinkedSchool>
  search: SchoolSearch | null
  /** Read the live list once; after a failed read (built-in list meanwhile), try again. */
  load: () => Promise<void>
  /** Ask for one school by its link, unless it was found or is being asked for already. */
  resolveLink: (slug: string) => Promise<void>
  /** Ask for schools by name. `cancel` drops the question: the person typed on, or left. */
  searchFor: (q: string, cancel?: AbortSignal) => Promise<void>
}

export const DIRECTORY_TIMEOUT_MS = 8000

/** Runs a read that is given up on after DIRECTORY_TIMEOUT_MS, or when `cancel` says so. */
async function withTimeout<T>(read: (signal: AbortSignal) => Promise<T>, cancel?: AbortSignal): Promise<T> {
  const controller = new AbortController()
  const stop = () => controller.abort()
  const timer = setTimeout(stop, DIRECTORY_TIMEOUT_MS)
  cancel?.addEventListener('abort', stop)
  try {
    return await read(controller.signal)
  } finally {
    clearTimeout(timer)
    cancel?.removeEventListener('abort', stop)
  }
}

const isSettled = (status: DirectoryStatus) => status === 'live' || status === 'fallback'

export const useSchoolDirectoryStore = create<SchoolDirectoryState>((set, get) => ({
  schools: SIGNUP_SCHOOLS,
  status: 'idle',
  linked: new Map(),
  search: null,
  load: async () => {
    const { status } = get()
    if (status === 'loading' || status === 'live') return
    set({ status: 'loading' })
    try {
      const schools = await withTimeout(fetchSignupDirectory)
      set({ schools, status: 'live' })
    } catch {
      set({ status: 'fallback' })
    }
  },
  resolveLink: async (slug) => {
    const key = slug.toLowerCase()
    const known = get().linked.get(key)
    if (!key || known?.school || known?.status === 'loading' || known?.status === 'retrying') return
    const keep = (answer: LinkedSchool) => set((s) => ({ linked: new Map(s.linked).set(key, answer) }))
    keep({ status: known?.status === 'failed' ? 'retrying' : 'loading', school: null })
    try {
      keep({ status: 'done', school: await withTimeout((signal) => findSchoolBySlug(key, signal)) })
    } catch {
      keep({ status: 'failed', school: null })
    }
  },
  searchFor: async (q, cancel) => {
    const asked: SchoolSearch = { q, status: 'loading', found: get().search?.found ?? [] }
    set({ search: asked })
    // Only the newest question's answer counts.
    const keep = (answer: Partial<SchoolSearch>) => {
      if (get().search === asked && !cancel?.aborted) set({ search: { ...asked, ...answer } })
    }
    try {
      keep({ status: 'done', found: await withTimeout((signal) => searchSchools(q, signal), cancel) })
    } catch {
      keep({ status: 'failed' })
    }
  },
}))

/**
 * The school a /signup/<slug> link names: from the list, else by its link.
 * `pending` until both have been asked, so a page shows nothing yet rather
 * than "school not found" for a school the list doesn't have. `failed` when
 * the link couldn't be checked, and while it is checked again.
 */
export function schoolForSlug(
  state: Pick<SchoolDirectoryState, 'schools' | 'status' | 'linked'>,
  slug: string,
): { school: SignupSchool | null; pending: boolean; failed: boolean } {
  const answer = state.linked.get(slug.toLowerCase())
  const school = findSignupSchoolBySlug(slug, state.schools) ?? answer?.school ?? null
  const asked = !slug || (answer !== undefined && answer.status !== 'loading')
  const pending = !school && !(isSettled(state.status) && asked)
  return { school, pending, failed: !school && !pending && (answer?.status === 'failed' || answer?.status === 'retrying') }
}

/** Letters before the server is asked too, and the most it takes. */
const SEARCH_MIN = 3
const SEARCH_MAX = 60

/** What to ask the server for a typed search, or null while it is too short. */
export function searchTerm(query: string): string | null {
  const q = query.trim().slice(0, SEARCH_MAX)
  return q.length >= SEARCH_MIN ? q : null
}

/**
 * What a search on /signup shows: the list's matches at once, then the schools
 * the server finds. `searching` until it answers; `failed` when it couldn't be
 * asked, so a school may be missing.
 */
export function schoolsForSearch(
  state: Pick<SchoolDirectoryState, 'schools' | 'search'>,
  query: string,
): { schools: SignupSchool[]; searching: boolean; failed: boolean } {
  const q = searchTerm(query)
  const answer = state.search?.q === q ? state.search : null
  return {
    schools: searchSignupSchools(state.schools, query, q ? state.search?.found ?? [] : []),
    searching: q !== null && (!answer || answer.status === 'loading'),
    failed: q !== null && answer?.status === 'failed',
  }
}

/** True once the live list is in, or has failed. */
export const directorySettled = (state: Pick<SchoolDirectoryState, 'status'>): boolean => isSettled(state.status)
