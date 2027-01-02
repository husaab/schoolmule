// services/types/observeSchools.d.ts
// Observe → Schools (owner only): /api/observe/schools.

export interface ObserveSchool {
  code: string
  name: string
  slug: string
  showOnSignup: boolean
  /** 1-based place on /signup; null when hidden. */
  position: number | null
  /** Uploaded logo; null means the built-in file or the initial. */
  logoUrl: string | null
  users: number
  students: number
  activeAdmins: number
  pendingAdmins: number
  activeYear: string | null
  createdAt: string
  /** Made here, or by its own founder on /start. */
  origin: 'founder' | 'self_serve'
  status: 'active' | 'suspended'
  suspendedAt: string | null
  /** The owner's note. */
  suspendedReason: string | null
  /** Null for a school without a trial. */
  trialEndsAt: string | null
  sizeBand: import('./schoolSignup').SizeBand | null
  gradesOffered: string[] | null
  /** Who made it on /start. */
  founderEmail: string | null
  canDelete: boolean
  /** Why it can't be deleted ("It has 12 accounts."), or null. */
  deleteBlockedReason: string | null
  /** Null while the server has no Media Library tables. */
  mediaLibrary?: SchoolMediaLibrary | null
  /** Null for a school that never touched high school grades. */
  highSchool?: import('./highSchool').ObserveHighSchool | null
  /** Absent on a server without plans, null while plans are off. */
  billing?: import('./billing').ObserveSchoolBilling | null
}

export interface SchoolMediaLibrary {
  enabled: boolean
  /** Folders may be shared with families. */
  familiesEnabled: boolean
  limitBytes: number
  usedBytes: number
  /** Estimated from the links handed out this month (UTC). */
  downloadsThisMonth: number
  /** Of that, what families looked at and saved. */
  familyDownloadsThisMonth: number
}

export type Honorific = 'Mr.' | 'Ms.' | 'Mrs.' | 'Dr.'

export interface AdminInviteInput {
  honorific?: Honorific | null
  firstName: string
  lastName: string
  email: string
}

export interface SchoolAdmin {
  userId: string
  honorific: Honorific | null
  firstName: string
  lastName: string
  email: string
  status: 'ACTIVE' | 'PENDING'
  /** One of the platform owner's own accounts. */
  isPlatformOwner: boolean
  invitedAt: string
  inviteExpiresAt: string | null
  lastLoginAt: string | null
}

export interface CreateSchoolResult {
  school: ObserveSchool
  invites: { userId?: string; email: string; inviteSent: boolean; error?: string }[]
}

export interface SchoolLogoResult {
  logoUrl: string | null
  emailLogoUrl: string | null
  /** The upload also became the report-card logo (the school had none). */
  reportCardLogo: boolean
}

/** How far someone got on /start. */
export type SchoolSignupState = 'code_sent' | 'has_account' | 'proven' | 'created'

export interface SchoolSignupCounts {
  started: number
  proven: number
  created: number
}

/** GET /observe/schools/signups: the latest 30, newest first. */
export interface SchoolSignups {
  counts: { last7Days: SchoolSignupCounts }
  recent: {
    email: string
    fullName: string
    method: 'code' | 'google'
    state: SchoolSignupState
    schoolCode: string | null
    /** Known once the school is made, when given. Absent on an older server. */
    heardFrom?: string | null
    cameFrom?: string | null
    createdAt: string
  }[]
}
