// How a school's built-in reports are worded: the one choice in School Settings
// (`schools.report_wording`). A new school starts neutral; the schools that were
// on SchoolMule before the choice existed keep the Islamic wording they print.

import type { ReportWording } from '@/reportkit/types'

export type { ReportWording }

export const REPORT_WORDINGS: { value: ReportWording; label: string }[] = [
  { value: 'neutral', label: 'General' },
  { value: 'islamic', label: 'Islamic school' },
]

export const REPORT_WORDING_HINT =
  'Islamic school adds Quran, Arabic and Islamic Studies to the SK progress report and the student agenda, and Islamic conduct to the grades 1–8 progress report. Report cards are the same either way.'

export const reportWordingLabel = (wording: ReportWording | null | undefined): string =>
  REPORT_WORDINGS.find((w) => w.value === wording)?.label ?? 'Not set'

/**
 * The signed-in person's school's wording. A session from before the choice
 * existed doesn't say, and then every row shows, as it did.
 */
export const wordingOf = (user: { schoolReportWording?: ReportWording | null }): ReportWording => user.schoolReportWording ?? 'islamic'
