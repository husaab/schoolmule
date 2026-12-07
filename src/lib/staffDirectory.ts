// src/lib/staffDirectory.ts
// The staff directory's linking with staff accounts, kept pure so the web and
// the app (which copies this file) decide the same way (staffDirectory.test.ts).
//
// An entry can follow a teacher or admin account: its name, email, classes
// and homeroom then come from the account (the backend's
// services/staffDirectory.js), and the office keeps the role, phone and hours.
// Sync with staff accounts adds an entry for each account without one, and
// links an entry the office typed in with the same email instead of adding a
// second one.

import type { StaffAccount, StaffPayload, StaffSyncRequest } from '@/services/types/staff'

const gradeLabel = (g: string) => (g === 'JK' || g === 'SK' ? g : `Grade ${g}`)

/** "4" → "Grade 4", "SK" → "SK", "4, 5" → "Grade 4 and Grade 5". Null for none. */
export const homeroomLabel = (grade?: string | number | null): string | null => {
  const grades = String(grade ?? '')
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean)
  if (grades.length === 0) return null
  const labels = grades.map(gradeLabel)
  return labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
}

/** One account in the sync list: a new entry to add, or a typed-in entry to link. */
export type SyncRow =
  | { kind: 'add'; account: StaffAccount }
  | { kind: 'link'; account: StaffAccount; staffId: string }

/** Every account without a linked entry, people already listed by email first, then A to Z. */
export const syncRows = (accounts: StaffAccount[]): SyncRow[] =>
  accounts
    .filter((a) => !a.linkedStaffId)
    .map((a): SyncRow => (a.emailStaffId ? { kind: 'link', account: a, staffId: a.emailStaffId } : { kind: 'add', account: a }))
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'link' ? -1 : 1))

/** A teacher, or an admin who also teaches (they belong in the directory like any teacher). */
const teaches = (a: StaffAccount): boolean => a.isTeachingStaff ?? a.accountRole === 'TEACHER'

/**
 * Ticked to start with: every link (they're already in the directory), and
 * everyone who teaches. Office-only admins are left for the office to tick,
 * since not every admin belongs in a list for families.
 */
export const defaultSyncSelection = (rows: SyncRow[]): Set<string> =>
  new Set(rows.filter((r) => r.kind === 'link' || teaches(r.account)).map((r) => r.account.userId))

export const syncPayload = (rows: SyncRow[], selected: Set<string>): StaffSyncRequest => ({
  add: rows.filter((r) => r.kind === 'add' && selected.has(r.account.userId)).map((r) => r.account.userId),
  link: rows
    .filter((r): r is Extract<SyncRow, { kind: 'link' }> => r.kind === 'link' && selected.has(r.account.userId))
    .map((r) => ({ staffId: r.staffId, userId: r.account.userId })),
})

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** The Sync button's words for what it will do: "Add 3 and link 1". */
export const syncActionLabel = ({ add, link }: StaffSyncRequest): string => {
  const parts = [add.length ? `add ${add.length}` : '', link.length ? `link ${link.length}` : ''].filter(Boolean)
  if (parts.length === 0) return 'Nothing selected'
  const text = parts.join(' and ')
  return text[0].toUpperCase() + text.slice(1)
}

/** After a sync: "Added 3 staff members and linked 1." */
export const syncResultMessage = ({ added, linked }: { added: number; linked: number }): string => {
  const parts = [
    added ? `added ${count(added, 'staff member', 'staff members')}` : '',
    linked ? `linked ${count(linked, 'entry', 'entries')} to ${linked === 1 ? 'its account' : 'their accounts'}` : '',
  ].filter(Boolean)
  if (parts.length === 0) return 'Everyone was already in the directory.'
  const text = `${parts.join(' and ')}.`
  return text[0].toUpperCase() + text.slice(1)
}

/**
 * The teachers the office hasn't put in the directory yet (to add, or to
 * link), for the nudge above the list. Office-only admins don't count: they are optional.
 */
export const unsyncedTeacherCount = (accounts: StaffAccount[]): number =>
  syncRows(accounts).filter((r) => r.kind === 'link' || teaches(r.account)).length

/** An account as a picker option: "Ms. Rana Saleh · Teacher". */
export const accountOptionLabel = (a: StaffAccount): string =>
  `${a.fullName || a.email || 'Unnamed account'} · ${a.accountRole === 'ADMIN' ? 'Admin' : 'Teacher'}${a.invitePending ? ' (invited)' : ''}`

/** Accounts the Add form can link: none already followed by an entry. */
export const linkableAccounts = (accounts: StaffAccount[]): StaffAccount[] => accounts.filter((a) => !a.linkedStaffId)

/** Entries matching a search: name, role, what they teach or homeroom. */
export const searchStaff = (staff: StaffPayload[], query: string): StaffPayload[] => {
  const needle = query.trim().toLowerCase()
  if (!needle) return staff
  return staff.filter((m) =>
    [m.fullName, m.staffRole, homeroomLabel(m.homeroomGrade), ...(Array.isArray(m.teachingAssignments) ? m.teachingAssignments : [])]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(needle),
  )
}

/** The office's footer line: "24 people, 20 following their staff accounts". */
export const directoryCountLine = (staff: StaffPayload[]): string => {
  const linked = staff.filter((m) => m.userId).length
  const people = count(staff.length, 'person', 'people')
  return linked ? `${people}, ${linked} following ${linked === 1 ? 'a staff account' : 'their staff accounts'}` : people
}
