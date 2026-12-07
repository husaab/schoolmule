// The staff inbox's "My threads / Whole school" switch.
//
// Only someone who sees every conversation (messages.all) has the choice;
// everyone else only ever sees their own. Teaching staff (a teacher, or an
// admin who also teaches) open on their own threads, so a principal who
// teaches finds their families' messages first. Everyone else opens on the
// whole school, as before. "My threads" is exactly what the unread badge and
// Needs reply count, so the list and the numbers agree.
//
// The choice lives in the URL (?scope=), written only when it differs from
// the person's default (the filter-memory convention). The app copies this file.

import { can, isTeachingStaff, type AccessUser } from './permissions'

export type InboxScope = 'mine' | 'school'

/** Whether this person gets the switch at all. */
export const hasInboxScopeChoice = (user: AccessUser | null | undefined): boolean => can(user, 'messages.all')

/** Where the inbox opens for this person. */
export const defaultInboxScope = (user: AccessUser | null | undefined): InboxScope =>
  isTeachingStaff(user) ? 'mine' : 'school'

/**
 * The scope to ask the server for: undefined when there is no choice (the
 * server scopes a teacher's list itself), else the URL's value or the default.
 */
export const inboxScopeOf = (user: AccessUser | null | undefined, param: string | null | undefined): InboxScope | undefined => {
  if (!hasInboxScopeChoice(user)) return undefined
  return param === 'mine' || param === 'school' ? param : defaultInboxScope(user)
}

/** The URL value for a choice: null when it is the person's default. */
export const inboxScopeParam = (user: AccessUser | null | undefined, next: InboxScope): InboxScope | null =>
  next === defaultInboxScope(user) ? null : next
