// src/services/types/staff.d.ts

/**
 * Represents a staff member record
 */
export interface StaffPayload {
  staffId: string;
  school: string;
  fullName: string;
  staffRole: string;
  teachingAssignments?: string[]; 
  homeroomGrade?: string;
  email?: string;
  phone?: string;
  preferredContact?: string;
  phoneContactHours?: string;
  emailContactHours?: string;
  createdAt: string;
  /** The matching account's avatar and signed photo URL (null when the row has no account). */
  avatar?: import('./profile').AvatarSpec | null;
  photoUrl?: string | null;
  /**
   * The teacher or admin account this entry follows (null: typed in by the
   * office). A linked entry's name, email, teaching assignments and homeroom
   * come from the account and its classes every time it is read.
   */
  userId?: string | null;
  /** Linked, and the role is worked out from the account (the office left it blank). */
  roleIsAuto?: boolean;
  /** Linked: the role it shows when the office leaves it blank. */
  autoRole?: string | null;
  /** Linked to an account that is archived or no longer staff (only the office sees these). */
  accountInactive?: boolean;
}

/** Who can see the directory (GET/PUT /staff/settings). */
export interface StaffDirectorySettings {
  /** false: staff only. Parents (and staff in their parent view) get 403 DIRECTORY_HIDDEN. */
  visibleToFamilies: boolean;
}

export interface StaffDirectorySettingsResponse {
  status: 'success' | 'failed';
  data: StaffDirectorySettings;
  message?: string;
}

/** A teacher or admin account, for linking (GET /staff/accounts, needs `users`). */
export interface StaffAccount {
  userId: string;
  /** With the salutation, as families see staff ("Ms. Rana Saleh"). */
  fullName: string | null;
  email: string | null;
  accountRole: 'TEACHER' | 'ADMIN';
  /** A teacher, or an admin who also teaches. Absent from an older backend: read as accountRole === 'TEACHER'. */
  isTeachingStaff?: boolean;
  invitePending: boolean;
  /** What a linked entry would show now. */
  teachingAssignments: string[];
  homeroomGrade: string | null;
  /** The role a linked entry shows until the office types one. */
  staffRole: string;
  /** The entry already following this account. */
  linkedStaffId: string | null;
  /** An entry the office typed in with this account's email, not linked yet. */
  emailStaffId: string | null;
}

export interface StaffAccountsResponse {
  status: 'success' | 'failed';
  data: StaffAccount[];
  message?: string;
}

/** POST /staff/sync: add an entry per account, link typed-in entries to theirs. */
export interface StaffSyncRequest {
  add: string[];
  link: { staffId: string; userId: string }[];
}

export interface StaffSyncResponse {
  status: 'success' | 'failed';
  data: { added: number; linked: number; skipped: number };
  message?: string;
}

/**
 * Response wrapper for list endpoints
 */
export interface StaffListResponse {
  status: 'success' | 'failed';
  data: StaffPayload[];
  message?: string;
}

/**
 * Response wrapper for single staff endpoints
 */
export interface StaffResponse {
  status: 'success' | 'failed';
  data: StaffPayload;
  message?: string;
}

/**
 * Request payload for creating/updating staff
 */
export interface StaffRequest {
  school: string;
  /** Follow this account (POST: a new linked entry; PATCH: link, or null to unlink). */
  userId?: string | null;
  /** Required without userId. On a linked entry these four come from the account and are ignored. */
  fullName?: string;
  /** Required without userId; blank on a linked entry = worked out from the account. */
  staffRole?: string;
  teachingAssignments?: string[];
  homeroomGrade?: string;
  email?: string;
  phone?: string;
  preferredContact?: string;
  phoneContactHours?: string;
  emailContactHours?: string;
}

/**
 * Response wrapper for delete endpoints
 */
export interface DeleteStaffResponse {
  status: 'success' | 'failed';
  message?: string;
}