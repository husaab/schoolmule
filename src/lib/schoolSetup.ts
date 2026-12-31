// src/lib/schoolSetup.ts
// Setting up a new school: the Get started checklist from the server's answer,
// the trial line, and who sees each. Pure (schoolSetup.test.ts).
// Days are the school's: Toronto's calendar.

import { GET_STARTED_PATH } from '@/lib/authRouting'
import { firstNameOf } from '@/lib/classroomText'
import { canOpenPath, isFullAdmin, type AccessUser } from '@/lib/permissions'
import { torontoDateKey } from '@/lib/studentAccounts'
import type { SchoolBilling } from '@/services/types/billing'
import type { SchoolSetup } from '@/services/types/schoolSetup'

/** Admin Panel → Sign-up page, and the poster to print from it. */
export const SIGN_UP_PAGE_PATH = '/admin-panel/sign-up-page'
export const SIGN_UP_POSTER_PATH = `${SIGN_UP_PAGE_PATH}/poster`

/** Where families and staff sign up for one school. */
export const signupPath = (slug: string): string => `/signup/${slug}`

export type SetupRowId = 'password' | 'school' | 'students' | 'staff' | 'share' | 'logo'

export interface SetupRow {
  id: SetupRowId
  label: string
  detail: string
  done: boolean
  /** The page that does it. A row without one opens where it is. */
  href?: string
}

const added = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many} added`

/** The checklist, in order. Choosing a password is on it only for someone who has none. */
export function setupRows({ steps }: Pick<SchoolSetup, 'steps'>): SetupRow[] {
  const rows: SetupRow[] = [
    { id: 'school', label: 'Create your school', detail: 'Done', done: true },
    {
      id: 'students',
      label: 'Add your students',
      detail: steps.students > 0 ? added(steps.students, 'student', 'students') : 'Their names, grades and parents',
      done: steps.students > 0,
      href: '/students',
    },
    {
      id: 'staff',
      label: 'Invite your staff',
      detail: steps.staff > 0 ? added(steps.staff, 'person', 'people') : 'They get an email to set a password',
      done: steps.staff > 0,
      href: '/admin-panel/users',
    },
    { id: 'share', label: 'Share your sign-up page', detail: 'A link, QR code and poster for families', done: steps.shared },
    { id: 'logo', label: 'Add your logo', detail: 'For your sign-up page, emails and report cards', done: steps.logo },
  ]
  if (steps.password) return rows
  return [{ id: 'password', label: 'Choose a password', detail: 'So you can sign in with your email next time', done: false }, ...rows]
}

export const setupComplete = (setup: Pick<SchoolSetup, 'steps'>): boolean => setupRows(setup).every((r) => r.done)

/** Who to bring in next: the students, then the staff, then nobody is missing. */
export const nextPeople = ({ steps }: Pick<SchoolSetup, 'steps'>): 'students' | 'staff' | null =>
  steps.students === 0 ? 'students' : steps.staff === 0 ? 'staff' : null

/** "Maple Grove Academy is ready, Sara." */
export function readyTitle(schoolName: string | null, fullName: string | null | undefined): string {
  const first = firstNameOf(fullName)
  return `${schoolName ?? 'Your school'} is ready${first ? `, ${first}` : ''}.`
}

const dayNumber = (key: string): number => Date.parse(`${key}T00:00:00Z`) / 86_400_000

/** "Free trial · 12 days left", or null for a school without a trial. */
export function trialLabel(trialEndsAt: string | null, now: Date): string | null {
  const ends = trialEndsAt ? new Date(trialEndsAt) : null
  if (!ends || Number.isNaN(ends.getTime())) return null
  if (now >= ends) return 'Free trial ended'
  return trialDays(torontoDateKey(ends), now)
}

/** The same from the last day of the trial ("2027-01-28"), all of which it has. */
function trialDays(lastDay: string, now: Date): string {
  const days = dayNumber(lastDay) - dayNumber(torontoDateKey(now))
  if (days < 0) return 'Free trial ended'
  if (days === 0) return 'Free trial ends today'
  return `Free trial · ${days} ${days === 1 ? 'day' : 'days'} left`
}

type TrialUser = AccessUser & { schoolTrialEndsAt?: string | null; schoolBilling?: SchoolBilling | null }

/**
 * The trial line for this person. Full admins only: nobody else at the school
 * can do anything about it. It goes once the school is read-only or its plan is
 * paid for: one chosen in the free trial keeps the line until its first charge.
 */
export function trialLineFor(user: TrialUser, now: Date): string | null {
  // A plan agreed with SchoolMule never came with a trial.
  if (!isFullAdmin(user) || user.schoolBilling?.ownerSet) return null
  const state = user.schoolBilling?.state
  const firstChargeOn = user.schoolBilling?.firstChargeOn
  if (state === 'active' && firstChargeOn) return now < new Date(firstChargeOn) ? trialLabel(firstChargeOn, now) : null
  if (state && state !== 'trial' && state !== 'grace') return null
  if (state === 'grace') return 'Free trial ended'
  if (user.schoolBilling?.lastDay) return trialDays(user.schoolBilling.lastDay, now)
  return trialLabel(user.schoolTrialEndsAt ?? null, now)
}

/** Whether Get started is in the menu. */
export const getStartedShows = (user: AccessUser & { schoolSetupOpen?: boolean }): boolean =>
  Boolean(user.schoolSetupOpen) && canOpenPath(GET_STARTED_PATH, user)
