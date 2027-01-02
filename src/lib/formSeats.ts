// src/lib/formSeats.ts
// Seats and days on a form, as the office sets and reads them, and the
// admissions form a school can start from. Pure; the app has a copy.
import type { FieldType, FormField, RegistrationForm, SeatCounts } from '@/services/types/registration'
import { showDay } from './calendarDay'

export const MAX_SEATS = 100000
export const SEATS_PROBLEM = 'Type seats as a whole number'

/** A seats box: a number, null for no limit (left blank), or undefined when it can't be read. */
export function parseSeats(text: string): number | null | undefined {
  const clean = text.trim()
  if (!clean) return null
  const n = Number(clean)
  return /^\d+$/.test(clean) && n <= MAX_SEATS ? n : undefined
}

export const canHaveSeats = (type: FieldType): boolean => type === 'select' || type === 'radio'
export const hasSeats = (f: Pick<FormField, 'fieldType' | 'seats'>): boolean => canHaveSeats(f.fieldType) && Object.keys(f.seats ?? {}).length > 0

/** The seats typed beside a question's options, kept by option: blanks are no limit. Null when none has one. */
export function seatsByOption(options: string[], texts: string[]): Record<string, number> | null {
  const out: Record<string, number> = {}
  options.forEach((option, i) => {
    const n = parseSeats(texts[i] ?? '')
    if (option.trim() && typeof n === 'number') out[option] = n
  })
  return Object.keys(out).length ? out : null
}

/** "38 seats on 2 options" */
export function seatsSummary(seats: Record<string, number> | null | undefined): string | null {
  const values = Object.values(seats ?? {})
  if (values.length === 0) return null
  const sum = values.reduce((a, b) => a + b, 0)
  return `${sum} ${sum === 1 ? 'seat' : 'seats'} on ${values.length} ${values.length === 1 ? 'option' : 'options'}`
}

export interface SeatLine { label: string; taken: number; seats: number; waiting: number; full: boolean }
/** Each limit on a form with what is taken, the whole form first. */
export function seatLines(counts: SeatCounts | null | undefined): SeatLine[] {
  if (!counts) return []
  const line = (label: string, taken: number, seats: number, waiting: number): SeatLine => ({ label, taken, seats, waiting, full: taken >= seats })
  return [
    ...(counts.total !== null ? [line('Whole form', counts.taken, counts.total, counts.waiting)] : []),
    ...counts.options.map((o) => line(o.option, o.taken, o.seats, o.waiting)),
  ]
}
/** "18 of 20 taken", "21 of 20 taken, 3 waiting" */
export const seatWords = (l: SeatLine): string => `${l.taken} of ${l.seats} taken${l.waiting ? `, ${l.waiting} waiting` : ''}`

const DAY: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }
/** When a published form isn't simply open: "Opens Sep 1, 2027", "Open until …", "Closed since …". Null without days. `today` is 'YYYY-MM-DD'. */
export function openWords(form: Pick<RegistrationForm, 'opensOn' | 'closesOn'>, today: string): string | null {
  const { opensOn, closesOn } = form
  if (opensOn && today < opensOn) return `Opens ${showDay(opensOn, DAY)}`
  if (closesOn && today > closesOn) return `Last day was ${showDay(closesOn, DAY)}`
  return closesOn ? `Open until ${showDay(closesOn, DAY)}` : null
}

/** What to fix before a form's days and seats can be saved, or null. */
export function formLimitsProblem(d: { opensOn: string; closesOn: string; seats: string }): string | null {
  if (d.opensOn && d.closesOn && d.closesOn < d.opensOn) return 'The last day is before the day the form opens'
  const seats = parseSeats(d.seats)
  if (seats === undefined) return SEATS_PROBLEM
  return seats === 0 ? 'A form needs at least one seat. To stop taking responses, close it.' : null
}

// ─── A form to start from ─────────────────────────────────────────────

type Starter = Pick<FormField, 'fieldType' | 'label' | 'isRequired'> & Partial<FormField>
/** The questions of an admissions form, for a school to change. `grades`: the names of the grades it has. */
export function admissionsQuestions(grades: string[]): Starter[] {
  return [
    { fieldType: 'text', label: 'Child’s full name', isRequired: true, perChild: true },
    { fieldType: 'date', label: 'Date of birth', isRequired: true, perChild: true },
    { fieldType: 'select', label: 'Grade applying for', isRequired: true, perChild: true, options: grades },
    { fieldType: 'text', label: 'Current school', isRequired: false, perChild: true },
    { fieldType: 'textarea', label: 'Medical or allergy notes', isRequired: false, perChild: true },
    { fieldType: 'guardians', label: 'Parents and guardians', isRequired: true },
    { fieldType: 'textarea', label: 'Home address', isRequired: true },
    { fieldType: 'textarea', label: 'Anything else we should know?', isRequired: false },
  ]
}
