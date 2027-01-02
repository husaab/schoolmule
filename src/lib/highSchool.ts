// src/lib/highSchool.ts
// The words and small rules of School Settings → High school (the app copies
// this file). The server has the last word on every rule.

import type { FamiliesSee, HighSchoolSettings, HighSchoolSettingsInput } from '@/services/types/highSchool'

export const highSchoolInput = (s: HighSchoolSettings): HighSchoolSettingsInput => ({
  enabled: s.enabled,
  topGrade: s.topGrade ?? '12',
  ministrySchoolNumber: s.ministrySchoolNumber ?? '',
  boardName: s.boardName ?? '',
  boardNumber: s.boardNumber ?? '',
  familiesSee: s.familiesSee ?? 'emailed',
})

/** When parents and students see a final mark and its credit. */
export const FAMILIES_SEE: readonly { value: FamiliesSee; label: string; hint: string }[] = [
  { value: 'emailed', label: 'Once the report card is emailed', hint: 'A final mark and its credit show when you email that report card, or once the school year is over.' },
  { value: 'locked', label: 'As soon as marks are locked', hint: 'Pick this if you hand out report cards on paper.' },
  { value: 'never', label: 'Not at all', hint: 'Families don’t see credits or progress toward the diploma. Report cards you email still show.' },
]

/** What is wrong with the form, or null when it can be saved. */
export const highSchoolProblem = (f: HighSchoolSettingsInput): string | null => {
  if (f.ministrySchoolNumber.trim() && !/^\d{6}$/.test(f.ministrySchoolNumber.trim())) return 'A Ministry school number (BSID) has 6 digits.'
  if (f.boardNumber.trim() && !/^B?\d{5,6}$/i.test(f.boardNumber.trim())) return 'A school board number has 5 or 6 digits, sometimes starting with B.'
  return null
}

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' })

/** Where the school stands with Ontario credits, and whether it can ask for them now. */
export function creditStanding(s: HighSchoolSettings): { title: string; text: string; canAsk: boolean } {
  const { granted, requestedAt, periods } = s.credits
  const open = periods.find((p) => !p.endedOn)
  if (granted) return { title: 'Ontario credits are on', text: `Confirmed by SchoolMule${open ? `, from ${day(open.grantedOn)}` : ''}. Courses can use Ministry codes, and marks earn credits.`, canAsk: false }
  if (requestedAt) return { title: 'Waiting for SchoolMule', text: 'We are checking your Ministry number and will turn credits on once it is confirmed. Everything else works in the meantime.', canAsk: false }
  const last = periods[0]?.endedOn
  const ended = last ? `Credits earned up to ${day(last)} stay valid. ` : ''
  return {
    title: 'Ontario credits are off',
    text: s.ministrySchoolNumber
      ? `${ended}If the Ministry lets your school grant credits, ask SchoolMule to turn them on.`
      : `${ended}If the Ministry lets your school grant credits, save your 6-digit Ministry number, then ask SchoolMule to turn them on. Without them, marks, courses and report cards still work.`,
    canAsk: s.enabled && Boolean(s.ministrySchoolNumber),
  }
}
