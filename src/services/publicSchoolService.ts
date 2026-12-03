// services/publicSchoolService.ts
// The public school directory behind /signup (GET /public/schools): which
// schools families and staff can sign up for, in order, with an uploaded logo
// where the school has one. No sign-in, so it uses fetch directly: apiClient
// would treat an error as a session problem.

import { signupSchoolsFrom, type SignupSchool } from '@/lib/schoolUtils'

export interface DirectorySchool {
  code: string
  slug: string
  name: string
  logoUrl: string | null
  position: number | null
}

export async function fetchSignupDirectory(signal?: AbortSignal): Promise<SignupSchool[]> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/public/schools`, { signal })
  if (!res.ok) throw new Error(`School directory answered ${res.status}`)
  const body = (await res.json()) as { data?: DirectorySchool[] }
  if (!Array.isArray(body.data)) throw new Error('School directory answered without a list')
  return signupSchoolsFrom(body.data)
}
