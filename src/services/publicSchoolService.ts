// services/publicSchoolService.ts
// The public school directory behind /signup (GET /public/schools): which
// schools families and staff can sign up for, in order, with an uploaded logo
// where the school has one. A school made on /start isn't in that list: it is
// found by its own link or by a search. No sign-in, so this uses fetch
// directly: apiClient would treat an error as a session problem.

import { signupSchoolsFrom, type SignupSchool } from '@/lib/schoolUtils'

export interface DirectorySchool {
  code: string
  slug: string
  name: string
  logoUrl: string | null
  position: number | null
  /** Its highest grade where it has a high school. Only when asked for by its link. */
  topGrade?: string | null
}

/** A school found by link or by search: the same, without a place in the list. */
type FoundSchool = Omit<DirectorySchool, 'position'>

const read = (path: string, signal?: AbortSignal) => fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/public/schools${path}`, { signal })

async function readList(path: string, signal?: AbortSignal): Promise<SignupSchool[]> {
  const res = await read(path, signal)
  if (!res.ok) throw new Error(`School directory answered ${res.status}`)
  const body = (await res.json()) as { data?: FoundSchool[] }
  if (!Array.isArray(body.data)) throw new Error('School directory answered without a list')
  return signupSchoolsFrom(body.data)
}

export const fetchSignupDirectory = (signal?: AbortSignal): Promise<SignupSchool[]> => readList('', signal)

/** Schools whose name contains `q` (3 to 60 characters), in the directory or not. */
export const searchSchools = (q: string, signal?: AbortSignal): Promise<SignupSchool[]> => readList(`/find?q=${encodeURIComponent(q)}`, signal)

/** The school a /signup/<slug> link names, in the directory or not; null when there is none. */
export async function findSchoolBySlug(slug: string, signal?: AbortSignal): Promise<SignupSchool | null> {
  const res = await read(`/by-slug/${encodeURIComponent(slug)}`, signal)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`School lookup answered ${res.status}`)
  const body = (await res.json()) as { data?: FoundSchool }
  if (!body.data?.code) throw new Error('School lookup answered without a school')
  return signupSchoolsFrom([body.data])[0]
}
