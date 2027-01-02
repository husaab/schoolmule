// The days of a free trial that begins today, for the pricing page: counted the
// way the backend counts them (TRIAL_DAYS in services/schoolSignup/rules.js;
// GRACE_DAYS and BANNER_FROM_DAYS_LEFT in services/billing/rules.js), on
// Toronto's calendar. The last day of each part is worked in full, so what
// follows starts the day after it. Change them together.

import { torontoDateKey } from '@/lib/studentAccounts'

const TRIAL_DAYS = 30
const REMINDER_DAYS_LEFT = 7
const GRACE_DAYS = 7

/** Days from today to each moment of the trial. */
export const TRIAL_MOMENTS = {
  start: 0,
  reminder: TRIAL_DAYS - REMINDER_DAYS_LEFT,
  lastFreeDay: TRIAL_DAYS,
  readOnly: TRIAL_DAYS + GRACE_DAYS + 1,
} as const

export type TrialMoment = keyof typeof TRIAL_MOMENTS

/** Today in Toronto: "2027-01-02". */
export const torontoToday = (): string => torontoDateKey(new Date())

/** "February 1": the day a moment falls on for a school that starts on `today`. */
export function trialDate(today: string, moment: TrialMoment): string {
  const day = new Date(`${today}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() + TRIAL_MOMENTS[moment])
  return day.toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'long', day: 'numeric' })
}

/** The same moment before the visitor's day is known: the page is made ahead of time. */
export const trialDay = (moment: TrialMoment): string => (TRIAL_MOMENTS[moment] === 0 ? 'Today' : `In ${TRIAL_MOMENTS[moment]} days`)
