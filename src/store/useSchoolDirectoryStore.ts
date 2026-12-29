// src/store/useSchoolDirectoryStore.ts
// The /signup directory, read once per visit from GET /public/schools. Until
// it arrives (or when it can't be read) the list built into this release
// (SIGNUP_SCHOOLS) stands in, so the page never waits on an empty grid. A read
// gives up after DIRECTORY_TIMEOUT_MS, so a link to a school added since this
// release never waits forever; a failed read is tried again on the next page.
//
// A school that isn't in the list (made on /start, or hidden from the grid)
// is asked for by its own link: `linked` keeps those answers.

import { create } from 'zustand'
import { findSignupSchoolBySlug, SIGNUP_SCHOOLS, type SignupSchool } from '@/lib/schoolUtils'
import { fetchSignupDirectory, findSchoolBySlug } from '@/services/publicSchoolService'

type DirectoryStatus = 'idle' | 'loading' | 'live' | 'fallback'

/** `school` is null while loading, after a failure, and when no school has that link. */
type LinkedSchool = { status: 'loading' | 'done' | 'failed'; school: SignupSchool | null }

interface SchoolDirectoryState {
  schools: SignupSchool[]
  status: DirectoryStatus
  /** Schools asked for by link, keyed by the link in small letters. */
  linked: Record<string, LinkedSchool>
  /** Read the live list once; after a failed read (built-in list meanwhile), try again. */
  load: () => Promise<void>
  /** Ask for one school by its link, once; after a failed read, try again. */
  resolveLink: (slug: string) => Promise<void>
}

export const DIRECTORY_TIMEOUT_MS = 8000

async function withTimeout<T>(read: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), DIRECTORY_TIMEOUT_MS)
  try {
    return await read(controller.signal)
  } finally {
    clearTimeout(timer)
  }
}

const isSettled = (status: DirectoryStatus) => status === 'live' || status === 'fallback'

export const useSchoolDirectoryStore = create<SchoolDirectoryState>((set, get) => ({
  schools: SIGNUP_SCHOOLS,
  status: 'idle',
  linked: {},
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
    const known = get().linked[key]
    if (!key || (known && known.status !== 'failed')) return
    const keep = (answer: LinkedSchool) => set((s) => ({ linked: { ...s.linked, [key]: answer } }))
    keep({ status: 'loading', school: null })
    try {
      keep({ status: 'done', school: await withTimeout((signal) => findSchoolBySlug(key, signal)) })
    } catch {
      keep({ status: 'failed', school: null })
    }
  },
}))

/**
 * The school a /signup/<slug> link names: from the list, else by its link.
 * `pending` until both have been asked, so a page shows nothing yet rather
 * than "school not found" for a school the list doesn't have.
 */
export function schoolForSlug(
  state: Pick<SchoolDirectoryState, 'schools' | 'status' | 'linked'>,
  slug: string,
): { school: SignupSchool | null; pending: boolean } {
  const answer = state.linked[slug.toLowerCase()]
  const school = findSignupSchoolBySlug(slug, state.schools) ?? answer?.school ?? null
  const asked = !slug || (answer !== undefined && answer.status !== 'loading')
  return { school, pending: !school && !(isSettled(state.status) && asked) }
}

/** True once the live list is in, or has failed. */
export const directorySettled = (state: Pick<SchoolDirectoryState, 'status'>): boolean => isSettled(state.status)
