// src/lib/addPeople.ts
// Users → Add people: what has to be filled in for each person, and sending
// them one after another. Pure: what calls the server is handed in.

import { addRelationForEach, addRelationsSummary } from '@/lib/addRelations'
import { cleanPhone } from '@/lib/phone'
import { isApiError } from '@/services/apiClient'
import type { Honorific, InviteUserRequest, ParentInviteStatus, ParentOnFile } from '@/services/types/adminUser'
import type { CreateParentStudentRequest, ParentStudentResponse } from '@/services/types/parentStudent'

export type PeopleKind = 'staff' | 'parents'

/** One person on the form. The staff's and the parents' own fields stay blank on the other. */
export interface Person {
  id: number
  firstName: string
  lastName: string
  email: string
  phone: string
  // Staff
  role: 'TEACHER' | 'ADMIN'
  honorific: Honorific | ''
  /** '' is the built-in Teacher or Admin. */
  accessRoleId: string
  alsoTeaches: boolean
  // Parents
  relation: string
  /** What they are to the child, where `relation` is "Other". */
  otherRelation: string
}

export const OTHER = 'Other'
export const RELATIONS = ['Mother', 'Father', 'Guardian', 'Grandparent', OTHER] as const

export const newPerson = (id: number, over: Partial<Person> = {}): Person => ({
  id, firstName: '', lastName: '', email: '', phone: '', role: 'TEACHER', honorific: '', accessRoleId: '', alsoTeaches: false, relation: '', otherRelation: '', ...over,
})

/** Nothing typed: a spare row, which is left alone. */
export const isBlank = ({ firstName, lastName, email, phone }: Person): boolean => ![firstName, lastName, email, phone].some((v) => v.trim())

export const relationOf = ({ relation, otherRelation }: Pick<Person, 'relation' | 'otherRelation'>): string =>
  (relation === OTHER ? otherRelation.trim() : relation)

export const personName = ({ firstName, lastName }: Pick<Person, 'firstName' | 'lastName'>): string => `${firstName.trim()} ${lastName.trim()}`.trim()

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type PersonField = 'firstName' | 'lastName' | 'email' | 'phone' | 'relation'
export type PersonProblems = Partial<Record<PersonField, string>>

/** What is missing or wrong on one person. A parent without an email is kept as a contact, so they need a child to be one of. */
export function problemsOf(person: Person, kind: PeopleKind, others: readonly Person[], childCount: number): PersonProblems {
  const problems: PersonProblems = {}
  const email = person.email.trim().toLowerCase()
  if (!person.firstName.trim()) problems.firstName = 'Add a first name.'
  if (!person.lastName.trim()) problems.lastName = 'Add a last name.'
  if (!email && kind === 'staff') problems.email = 'Add an email. They sign in with it.'
  else if (!email && !childCount) problems.email = 'Add an email, or choose a child to keep them as a contact for.'
  else if (email && !EMAIL.test(email)) problems.email = 'This isn’t a whole email address.'
  else if (email && others.some((o) => o.id !== person.id && o.email.trim().toLowerCase() === email)) problems.email = 'Two people here have this email. Everyone needs their own.'
  if (person.phone.trim() && !cleanPhone(person.phone)) problems.phone = 'This doesn’t look like a full phone number.'
  if (kind === 'parents' && childCount && !relationOf(person)) problems.relation = person.relation === OTHER ? 'Say what they are to the child.' : 'Choose what they are to the child.'
  return problems
}

/** What the server is asked for one person. */
export function inviteRequest(person: Person, kind: PeopleKind, childIds: readonly string[], fullAdmin: boolean): InviteUserRequest {
  const base = { firstName: person.firstName.trim(), lastName: person.lastName.trim(), email: person.email.trim(), phone: cleanPhone(person.phone) }
  if (kind === 'parents') {
    return { ...base, role: 'PARENT', ...(childIds.length ? { children: childIds.map((studentId) => ({ studentId, relation: relationOf(person) })) } : {}) }
  }
  const admin = fullAdmin && person.role === 'ADMIN'
  return {
    ...base,
    role: admin ? 'ADMIN' : 'TEACHER',
    honorific: person.honorific || null,
    ...(fullAdmin && person.accessRoleId ? { accessRoleId: person.accessRoleId } : {}),
    ...(admin && person.alsoTeaches ? { alsoTeaches: true } : {}),
  }
}

/** How it went for one person. `warn`: they are added, and something is left to do. */
export interface PersonDone {
  id: number
  name: string
  text: string
  warn?: boolean
}
export interface PersonFailed {
  id: number
  message: string
}

const GAP_MS = 600 // between two emails: the provider's limit
const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms) })

/** Whether the answer never came, so that it may have been done all the same. */
const noAnswer = (err: unknown) => (isApiError(err) ? [408, 502, 503, 504].includes(err.status) : err instanceof TypeError)

/**
 * Sends them one at a time, in order. One that is refused doesn't stop the
 * others; no connection, or a limit on invites, would stop them all, so the
 * rest stay on the form.
 */
export async function sendEach(people: readonly Person[], send: (person: Person) => Promise<Omit<PersonDone, 'id' | 'name'>>, onDone: (so: PersonDone) => void, gapMs = GAP_MS): Promise<PersonFailed[]> {
  const failed: PersonFailed[] = []
  for (const [i, person] of people.entries()) {
    try {
      if (i) await wait(gapMs)
      const so = await send(person)
      onDone({ id: person.id, name: personName(person), ...so })
    } catch (err) {
      const stops = noAnswer(err) || (isApiError(err) && err.status === 429)
      failed.push({ id: person.id, message: noAnswer(err) ? `We lost the connection, so we can’t tell if this went through. Look for them in ${person.email.trim() ? 'Users' : 'Parent Relations'} before you try again.` : (err as Error).message })
      if (stops) {
        failed.push(...people.slice(i + 1).map(({ id }) => ({ id, message: 'Not sent yet.' })))
        break
      }
    }
  }
  return failed
}

/**
 * A parent without an email: on each child's list of contacts, with no account.
 * Nothing on the server stops the same contact twice, so a lost connection is
 * never passed off as "not added".
 */
export async function keepAsContact<S extends { studentId: string; name: string }>(
  person: Person,
  family: S[],
  create: (contact: CreateParentStudentRequest) => Promise<ParentStudentResponse>,
): Promise<Omit<PersonDone, 'id' | 'name'>> {
  const contact = { relation: relationOf(person), parentId: null, parentName: personName(person), parentEmail: null, parentNumber: cleanPhone(person.phone) }
  let lost: unknown = null
  const { added, failed } = await addRelationForEach(family, async ({ studentId }) => {
    if (lost) throw lost
    try {
      return await create({ studentId, ...contact })
    } catch (err) {
      if (noAnswer(err)) lost = err
      throw err
    }
  })
  if (!added.length) throw lost ?? new Error(addRelationsSummary(0, failed))
  if (lost) return { text: `Added for ${added.map((a) => a.student.name).join(', ')}, and then we lost the connection. Look in Parent Relations before you add the rest.`, warn: true }
  // On the form again, the ones that went through would be added twice.
  if (failed.length) return { text: `${addRelationsSummary(added.length, failed)}. Add the rest in Parent Relations.`, warn: true }
  return { text: 'Added as a contact' }
}

// ── Parents on the students' files ─────────────────────────────────────────

/** People in one request. */
export const ON_FILE_AT_ONCE = 10

/** Why somebody on a file can't be invited, under their name. */
const BLOCKED: Record<NonNullable<ParentOnFile['blocked']>, string> = {
  TAKEN: 'This email belongs to an account we can’t link here. Use another email for them.',
  STUDENT: 'This is a student’s own email. A parent needs theirs.',
  CLOSED: 'Their account is archived or waiting for approval. Put that right in Users first.',
  NEW_STAFF: 'This is a staff account that hasn’t been set up yet.',
  OTHER_NAME: 'This email is on the account of somebody with another name. If it is theirs, link the account in Parent Relations.',
}
export const blockedText = (why: NonNullable<ParentOnFile['blocked']>): string => BLOCKED[why] ?? 'This email can’t be used for a parent.'

const count = (n: number, one: string, many: string): string => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`

/** "42 parents on your student files aren’t on SchoolMule yet." */
export function onFileLine(parents: readonly ParentOnFile[]): string | null {
  const ready = parents.filter((p) => !p.blocked).length
  return ready ? `${count(ready, 'parent on your student files isn’t', 'parents on your student files aren’t')} on SchoolMule yet.` : null
}

/** How inviting them went, in a sentence or two. */
export function onFileDone(results: readonly { status: ParentInviteStatus }[], notReached: number): { text: string; bad: boolean } {
  const n = (status: ParentInviteStatus) => results.filter((r) => r.status === status).length
  const parts: string[] = []
  if (n('invited')) parts.push(`${count(n('invited'), 'invite', 'invites')} sent.`)
  if (n('linked')) parts.push(`${count(n('linked'), 'parent', 'parents')} who already had an account ${n('linked') === 1 ? 'was' : 'were'} linked to their children.`)
  if (n('not_sent')) parts.push(`${count(n('not_sent'), 'account was', 'accounts were')} made, but the email didn’t go out. Open them in Users and press Resend invite.`)
  const full = n('full')
  if (full) parts.push(`Your school has reached today’s limit on invites. The other ${(full + notReached).toLocaleString('en-CA')} can go out tomorrow.`)
  const left = n('failed') + (full ? 0 : notReached)
  if (left) parts.push(`${count(left, 'invite', 'invites')} didn’t go out. Try again in a few minutes: nobody gets two.`)
  return { text: parts.join(' ') || 'Everyone here was invited already.', bad: n('not_sent') + full + left > 0 }
}
