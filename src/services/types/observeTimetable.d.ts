// services/types/observeTimetable.d.ts
// Observe → Timetable leads (owner only): the free timetable generator's workspaces,
// /api/observe/timetable-workspaces. Never a workspace's setup: only these facts.

export interface TimetableLead {
  id: string
  orgName: string | null
  contactName: string | null
  role: string | null
  email: string | null
  template: string | null
  runsUsed: number
  scheduleCount: number
  marketingConsent: boolean
  /** When they asked to move their timetable into SchoolMule. */
  moveRequestedAt: string | null
  /** When they asked for more than the free runs. */
  wantMoreAt: string | null
  createdAt: string
  lastActiveAt: string | null
}

export interface TimetableImportInput {
  school: string
  schoolYearId: string
}

export interface TimetableImportResult {
  ok: boolean
  /** The draft schedules made in the school's planner. */
  scheduleIds: string[]
  /** Teachers whose staff-account link was kept only because the new name matched the account. */
  keptByAccount: { id: string; name: string; was: string }[]
  /** Lessons that couldn't be mapped onto the school's planner, so they're missing from the drafts. */
  droppedLessons: number
  /** Why nothing was imported, when `ok` is false. */
  message?: string
}

/** One of a school's years, for the import form. */
export interface ObserveSchoolYear {
  schoolYearId: string
  label: string
  isActive: boolean
}
