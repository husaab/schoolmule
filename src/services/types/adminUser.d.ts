// src/services/types/adminUser.d.ts

import type { AccessClaims, SessionExtras } from './auth';

export type SchoolRole = 'ADMIN' | 'TEACHER' | 'PARENT';

/** A user account as seen from the admin Users page. */
export interface SchoolUser {
  userId: string;
  username: string;
  fullName: string;
  firstName: string;
  lastName: string;
  email: string;
  school: string;
  role: SchoolRole;
  /** Admins only: the title parents see when they message them (e.g. "Principal"). null = parents can't message them. */
  staffTitle: string | null;
  /** Staff only: Mr. | Ms. | Mrs. | Dr. before the name parents see ("Ms. Doha Chahade"); null = plain name. */
  honorific?: Honorific | null;
  /** Their own number (optional). Parent–teacher meetings show a teacher's to families with a phone call. */
  phone?: string | null;
  /** The custom access role (RBAC); null for the built-in Admin or Teacher. Optional until the backend sends it. */
  accessRoleId?: string | null;
  accessRoleName?: string | null;
  /** An ADMIN with no access role: only full admins may edit, archive, delete or preview them. */
  isFullAdmin?: boolean;
  /** Admins only: they also teach, so they're picked as a teacher and get the teacher's pages too. */
  alsoTeaches?: boolean;
  /** Every teacher, and an admin who also teaches (lib/permissions isTeachingStaff). */
  isTeachingStaff?: boolean;
  isVerified: boolean;
  isVerifiedSchool: boolean;
  /** Archived: kept with all their records, hidden from staff lists, can't sign in. */
  isArchived: boolean;
  archivedAt: string | null;
  /** Set when a signup was declined from the Approvals page (always archived too). */
  declinedAt: string | null;
  /** Created by an admin and hasn't set a password yet. */
  invitePending: boolean;
  /** null = the neutral avatar. */
  avatar?: import('./profile').AvatarSpec | null;
  /** Signed photo URL (null = no photo). */
  photoUrl?: string | null;
  createdAt: string;
  lastModifiedAt: string;
}

export interface SchoolUserDetails extends SchoolUser {
  /** Classes taught in the selected school year. */
  classes: { classId: string; grade: string; subject: string; termName: string | null; isLead: boolean }[];
  homeroom: { grade: string; studentCount: number }[];
  /** The staff directory entry linked to this account, else one with its email. */
  staffProfile: {
    staffId: string;
    fullName: string;
    staffRole: string;
    teachingAssignments: string[] | string | null;
    homeroomGrade: string | null;
    phone: string | null;
    preferredContact: string | null;
    phoneContactHours: string | null;
    emailContactHours: string | null;
    /** Linked to this account (else matched by email only). */
    linked?: boolean;
  } | null;
  children: { studentId: string; name: string; grade: string; relation: string | null }[];
  /** What must be reassigned before this account can be archived. */
  archiveBlockers: ArchiveBlockers;
  /** Two-step sign-in: null when nobody asks them for a code. Absent on an older backend. */
  twoStep?: import('./twoStep').TwoStepMethod | null;
}

export interface ArchiveBlockers {
  classes: { classId: string; grade: string; subject: string; termName: string | null; isLead?: boolean }[];
  homeroomStudents: number;
}

export type Honorific = 'Mr.' | 'Ms.' | 'Mrs.' | 'Dr.';

export interface InviteUserRequest {
  honorific?: Honorific | null;
  phone?: string | null;
  firstName: string;
  lastName: string;
  email: string;
  role: SchoolRole;
  /** Full admins only, staff roles only. Omitted = the built-in Admin or Teacher. */
  accessRoleId?: string | null;
  /** Admins only: they also teach. Omitted = no. */
  alsoTeaches?: boolean;
  /** Parents only: their children, linked in the same step. */
  children?: { studentId: string; relation: string }[];
}

/** POST /admin/users. */
export interface InvitedUser extends SchoolUser {
  inviteSent: boolean;
  /** Somebody who had an account here: they were linked to these children, and got no email. */
  linkedExisting?: boolean;
}

/** Somebody whose email is on a child's file, and who has no account linked to that child yet. */
export interface ParentOnFile {
  email: string;
  name: string;
  /** They can sign in already, and only get linked. */
  hasAccount: boolean;
  /** Why this address can't be invited. */
  blocked: 'TAKEN' | 'STUDENT' | 'CLOSED' | 'NEW_STAFF' | 'OTHER_NAME' | null;
  children: { name: string; grade: string }[];
}

/** GET /admin/users/parents-on-file: always the school's current year. */
export interface ParentsOnFile {
  parents: ParentOnFile[];
  studentsWithoutEmail: number;
  /** Invites a school on trial has left today; null where there is no limit. */
  invitesLeft: number | null;
}

/** not_sent: the account is there, the email isn't. skipped: not on the list any more. full: today's limit. */
export type ParentInviteStatus = 'invited' | 'linked' | 'not_sent' | 'skipped' | 'full' | 'failed';

export interface UpdateSchoolUserRequest {
  firstName: string;
  lastName: string;
  role: SchoolRole;
  isVerifiedSchool: boolean;
  /** Admins only; empty or omitted clears it. Ignored for other roles. */
  staffTitle?: string;
  /** Omitted keeps the stored title; null clears it. */
  honorific?: Honorific | null;
  /** Omitted keeps the stored number; null clears it. */
  phone?: string | null;
  /** Full admins only. null clears it (back to the built-in); omitted leaves it unchanged. */
  accessRoleId?: string | null;
  /**
   * Admins only: they also teach. Omitted keeps it (on for a teacher made an
   * admin). Turning it off while they still teach this year is refused (409,
   * `data.blockers`: their classes and homeroom count).
   */
  alsoTeaches?: boolean;
}

/** POST /admin/users/:id/impersonate — a login-shaped payload for the previewed user. */
export interface ImpersonationStart extends AccessClaims, SessionExtras {
  userId: string;
  username: string;
  fullName: string;
  email: string;
  school: string;
  /** STUDENT when an admin previews a student login (Admin Panel → Student accounts). */
  role: SchoolRole | 'STUDENT';
  /** Dual-role claims, when the backend sends them. The switcher is hidden during a preview anyway. */
  baseRole?: string;
  roles?: string[];
  isVerified: boolean;
  isVerifiedSchool: boolean;
  /** The previewed account's avatar (null = the neutral avatar). */
  avatar?: import('./profile').AvatarSpec | null;
  /** The previewed account's signed photo URL (null = no photo). */
  photoUrl?: string | null;
  activeTerm: string | false;
  activeSchoolYear: { schoolYearId: string; label: string } | null;
  schoolYears: import('./schoolYear').SchoolYear[];
  /** The admin who started the preview. */
  impersonator: { userId: string; username: string; fullName: string };
  /** Short-lived, read-only token for the previewed user. */
  token: string;
}

export interface AdminUserResponse<T> {
  status: 'success' | 'failed';
  message?: string;
  data: T;
}
