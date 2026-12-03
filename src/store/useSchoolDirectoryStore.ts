// src/store/useSchoolDirectoryStore.ts
// The /signup directory, read once per visit from GET /public/schools. Until
// it arrives (or when it can't be read) the list built into this release
// (SIGNUP_SCHOOLS) stands in, so the page never waits on an empty grid. A read
// gives up after DIRECTORY_TIMEOUT_MS, so a link to a school added since this
// release never waits forever; a failed read is tried again on the next page.

import { create } from 'zustand'
import { SIGNUP_SCHOOLS, type SignupSchool } from '@/lib/schoolUtils'
import { fetchSignupDirectory } from '@/services/publicSchoolService'

type DirectoryStatus = 'idle' | 'loading' | 'live' | 'fallback'

interface SchoolDirectoryState {
  schools: SignupSchool[]
  status: DirectoryStatus
  /** Read the live list once; after a failed read (built-in list meanwhile), try again. */
  load: () => Promise<void>
}

export const DIRECTORY_TIMEOUT_MS = 8000

export const useSchoolDirectoryStore = create<SchoolDirectoryState>((set, get) => ({
  schools: SIGNUP_SCHOOLS,
  status: 'idle',
  load: async () => {
    const { status } = get()
    if (status === 'loading' || status === 'live') return
    set({ status: 'loading' })
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), DIRECTORY_TIMEOUT_MS)
    try {
      const schools = await fetchSignupDirectory(controller.signal)
      set({ schools, status: 'live' })
    } catch {
      set({ status: 'fallback' })
    } finally {
      clearTimeout(timer)
    }
  },
}))
