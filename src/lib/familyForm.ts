// src/lib/familyForm.ts
// A public form for a family: questions asked for each child, the guardians
// question, and seats. Pure, so the web and the app share it. The server
// decides everything again (services/admissions in the backend).
import type { FormField, Guardian, PublicSeats } from '@/services/types/registration'

// ─── Guardians ────────────────────────────────────────────────────────

export const RELATIONS = ['Mother', 'Father', 'Guardian', 'Grandparent', 'Other']
export const MAX_GUARDIANS = 8
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const emptyGuardian = (): Guardian => ({ name: '', relation: '', email: '', phone: '' })

const tidy = (g: Guardian): Guardian => ({ name: g.name.trim(), relation: g.relation, email: g.email.trim(), phone: g.phone.trim() })
/** The people on the list: a row with no name, email or phone is nobody. */
export const guardiansGiven = (rows: Guardian[]): Guardian[] => rows.map(tidy).filter((g) => g.name || g.email || g.phone)

/** What to fix on a guardians question, in the server's words, or null. */
export function guardiansProblem(rows: Guardian[], required: boolean): string | null {
  const list = guardiansGiven(rows)
  if (list.length === 0) return required ? 'Add at least one person' : null
  for (const g of list) {
    if (!g.name) return 'Type the name of everyone you added.'
    if (!g.relation) return `Choose how ${g.name} is related to your child.`
    if (g.email && !EMAIL.test(g.email)) return `Check ${g.name}’s email address.`
    if (g.phone && !/\d/.test(g.phone)) return `Check ${g.name}’s phone number.`
    if (!g.email && !g.phone) return `Add an email or a phone number for ${g.name}.`
  }
  return null
}

// ─── Questions for each child ─────────────────────────────────────────

/** Where an answer is kept on the page: a family's question by its own id, a child's by the child too. */
export const slotOf = (child: string | null, fieldId: string): string => (child ? `${child}_${fieldId}` : fieldId)

export interface FormSections {
  /** The family's questions before the children. */
  before: FormField[]
  /** Asked for each child. The payment isn't here: it stands once, for everybody. */
  each: FormField[]
  after: FormField[]
  /** The number each question shows, in the order the page has them. */
  numbers: Record<string, number>
}

/** The form in the order the page shows it: the children stand where the first of their questions does. */
export function sectionsOf(fields: FormField[]): FormSections {
  const isEach = (f: FormField) => Boolean(f.perChild) && f.fieldType !== 'payment'
  const first = fields.findIndex(isEach)
  const before = first === -1 ? fields : fields.slice(0, first)
  const each = fields.filter(isEach)
  const after = first === -1 ? [] : fields.slice(first).filter((f) => !isEach(f))
  const numbers = Object.fromEntries([...before, ...each, ...after].map((f, i) => [f.fieldId, i + 1]))
  return { before, each, after, numbers }
}

const CHILD_NAME = /name of (the )?(student|child)|student.{0,10}name|child.{0,10}name|full name/i

/** The question that holds a child's name, as the server finds it. */
export function nameQuestion(fields: FormField[]): FormField | null {
  const text = fields.filter((f) => f.fieldType === 'text')
  const several = fields.some((f) => f.perChild)
  return text.find((f) => CHILD_NAME.test(f.label) && (f.perChild || !several)) ?? text.find((f) => f.perChild) ?? null
}

/** "Lina Haddad", or "Child 2" until there is a name. */
export const childTitle = (name: string | undefined, position: number): string => name?.trim().slice(0, 60) || `Child ${position}`

export const andList = (parts: string[]): string =>
  parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`

// ─── Seats ────────────────────────────────────────────────────────────

/** What the server said about these children's places, for as long as they and their answers stay the same. */
export interface SeatAnswer { about: string; waits: boolean[] }

export const aboutSeats = (children: { key: string; option: string }[]): string => JSON.stringify(children.map((c) => [c.key, c.option]))

/** Who would join the waitlist, as far as the page knows. Two children after one last seat is something only the server can say. */
export function whoWaits(seats: PublicSeats | null | undefined, children: { key: string; option: string }[], said: SeatAnswer | null): boolean[] {
  if (!seats) return children.map(() => false)
  if (said && said.about === aboutSeats(children)) return said.waits
  return children.map((c) => seats.allFull || (seats.fieldId !== null && seats.full.includes(c.option)))
}

/** What stands beside an option with no seats left, or null. */
export const optionNote = (seats: PublicSeats | null | undefined, fieldId: string, option: string): string | null =>
  seats && seats.fieldId === fieldId && seats.full.includes(option) ? (seats.whenFull === 'close' ? 'full' : 'full, waitlist only') : null

/** What a family reads where a child would wait. */
export function waitNote(seats: PublicSeats, { name, option, paid }: { name: string; option: string; paid: boolean }): string {
  const what = seats.allFull || !option ? 'This form' : option
  const nothing = paid ? ' There is nothing to pay for a child on the waitlist.' : ''
  return `${what} has no places left${seats.allFull || seats.full.includes(option) ? '' : ' after your other children'}. ${name} will join the waitlist.${nothing}`
}
