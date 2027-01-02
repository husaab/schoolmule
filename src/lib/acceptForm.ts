// src/lib/acceptForm.ts
// Accepting children from a form: what the dialog offers and says. The server
// works out what would happen (services/admissions/accept.js in the backend);
// this is only its words. Pure; the app has a copy.
import type { AcceptDecision, AcceptInvite, AcceptResult, AcceptRow } from '@/services/types/registrationAccept'
import type { FormField, SubmissionFamily } from '@/services/types/registration'
import { andList } from './familyForm'
import { hasSeats } from './formSeats'
import { gradeLabel } from './studentAccounts'

/** The server takes this many at once. */
export const ACCEPT_AT_ONCE = 200

/**
 * Whether a form is for children who may become students. A trip or a lunch
 * form has a child's name and grade too, so those alone say nothing.
 */
export const isForNewStudents = (fields: FormField[]): boolean =>
  fields.some((f) => f.fieldType === 'guardians' || Boolean(f.perChild) || hasSeats(f) || /date of birth|birth ?date|birthday/i.test(f.label))

const count = (n: number, one: string, many: string): string => `${n.toLocaleString('en-CA')} ${n === 1 ? one : many}`
const childrenWord = (n: number) => count(n, 'child', 'children')

// ─── What happens to each child ───────────────────────────────────────

/** A choice as the dropdown holds it: 'create', 'mark', 'skip', or 'update:<studentId>'. */
export type AcceptChoice = string
export interface ChoiceOption { value: AcceptChoice; label: string }

export function choicesFor(row: AcceptRow): ChoiceOption[] {
  const skip: ChoiceOption = { value: 'skip', label: 'Leave out' }
  // Added from this response already: there is only the status to set.
  if (row.action === 'mark' && row.student) return [{ value: 'mark', label: 'Mark accepted' }, skip]
  const mark: ChoiceOption = { value: 'mark', label: 'Mark accepted, add nobody' }
  const people = [...(row.student ? [row.student] : []), ...row.matches].filter((p, i, all) => all.findIndex((x) => x.studentId === p.studentId) === i)
  const same = people.map((p) => ({ value: `update:${p.studentId}`, label: `Same child as ${p.name ?? 'the student'}${p.grade ? `, ${gradeLabel(p.grade)}` : ''}` }))
  const create: ChoiceOption[] = row.action === 'error' ? [] : [{ value: 'create', label: 'Add as a new student' }]
  return [...same, ...create, mark, skip]
}

/** What the dropdown shows now; '' while the office still has to choose. */
export function choiceOf(row: AcceptRow): AcceptChoice {
  if (row.action === 'ask' || row.action === 'error') return ''
  return row.action === 'update' ? `update:${row.student?.studentId ?? ''}` : row.action
}

/** A choice as the server takes it. */
export function readChoice(choice: AcceptChoice): { decision: AcceptDecision; studentId: string | null } {
  const [decision, studentId] = choice.split(':')
  return { decision: decision as AcceptDecision, studentId: studentId || null }
}

export const acceptedRows = (rows: AcceptRow[]): AcceptRow[] => rows.filter((r) => ['create', 'update', 'mark'].includes(r.action))
export const openRows = (rows: AcceptRow[]): AcceptRow[] => rows.filter((r) => r.action === 'ask')
export const newRows = (rows: AcceptRow[]): AcceptRow[] => rows.filter((r) => r.action === 'create' || r.action === 'update')

/** "Accept Lina Haddad", "Accept 3 children". */
export function acceptLabel(rows: AcceptRow[]): string {
  const who = acceptedRows(rows)
  if (who.length === 0) return 'Accept'
  return who.length === 1 ? `Accept ${who[0].name}` : `Accept ${childrenWord(who.length)}`
}

/** What the office still has to do before the button works, or null. */
export function acceptBlocker(rows: AcceptRow[]): string | null {
  const open = openRows(rows).length
  if (open) return open === 1 ? `Choose what to do with ${openRows(rows)[0].name}.` : `Choose what to do with ${childrenWord(open)}.`
  return acceptedRows(rows).length === 0 ? 'Nobody here would be accepted.' : null
}

/** Which classes a child would join, in words. */
export const classesLine = (row: AcceptRow): string => {
  if (row.hasClasses) return 'Keeps the classes they are in'
  const grade = row.student?.grade ?? row.grade
  if (!grade) return 'No grade, so no classes'
  return row.classes ? `Joins ${count(row.classes, 'class', 'classes')} of ${gradeLabel(grade)}` : `${gradeLabel(grade)} has no classes yet`
}

// ─── What was done ────────────────────────────────────────────────────

/** "Lina Haddad is accepted, and a student now." "2 children accepted. 1 added as a new student and 1 was a student already." */
export function acceptDone(results: AcceptResult[], enrolled: number): { text: string; bad: boolean } {
  const n = (action: AcceptResult['action']) => results.filter((r) => r.action === action).length
  const [made, filled, marked, failed, left] = [n('create'), n('update'), n('mark'), n('error'), n('skip')]
  const all = made + filled + marked
  const one = results.find((r) => ['create', 'update', 'mark'].includes(r.action))
  const alone = all === 1 && one
  const parts = [all === 0 ? 'Nobody was accepted.' : alone ? `${one.name} is accepted${made ? ', and a student now' : filled ? '. They were a student already' : ''}.` : `${childrenWord(all)} accepted.`]
  const split = [
    made && `${made.toLocaleString('en-CA')} added as ${made === 1 ? 'a new student' : 'new students'}`,
    filled && `${filled.toLocaleString('en-CA')} ${filled === 1 ? 'was a student' : 'were students'} already`,
    marked && `${marked.toLocaleString('en-CA')} only marked accepted`,
  ].filter((s): s is string => Boolean(s))
  if (split.length && !alone) parts.push(`${andList(split)}.`)
  if (enrolled) parts.push(alone ? 'They are in their grade’s classes.' : 'The students are in their grade’s classes.')
  if (left) parts.push(`${childrenWord(left)} left as ${left === 1 ? 'it was' : 'they were'}.`)
  if (failed) parts.push(`${childrenWord(failed)} couldn’t be saved.`)
  return { text: parts.join(' '), bad: failed > 0 || all === 0 }
}

/** The parents an invite can go to. */
export const invitable = (people: AcceptInvite[]): AcceptInvite[] => people.filter((p) => !p.blocked)

// ─── A family's responses ─────────────────────────────────────────────

/** "Sent with Adam and Lina" */
export const familyLine = (family: SubmissionFamily | null | undefined): string | null =>
  family && family.others.length ? `Sent with ${andList(family.others.map((o) => o.name))}` : null

/** What goes with a response when it is deleted, in words. */
export function deleteWarning({ importedAs, family, all }: { importedAs: string | null; family: SubmissionFamily | null | undefined; all: boolean }): string {
  const others = family?.others.length ?? 0
  const what = all && others ? `All ${others + 1} children’s answers` : 'These answers'
  return `${what}, with any files and signature, are deleted for good.${importedAs ? ` ${importedAs} stays a student.` : ''}${all && others ? ' Anyone already added as a student stays one.' : ''}`
}
