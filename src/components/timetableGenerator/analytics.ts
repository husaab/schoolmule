// Web Analytics for the timetable generator. Props carry the template and counts only: never a name,
// a word the person typed, or a file name. The types enforce it.

import { trackEvent } from '@/components/marketing/film/filmEvents'
import type { TimetableSetup } from '@/lib/timetable/types'

export const TT_EVENTS = [
  'tt_describe', 'tt_read', 'tt_question_answered', 'tt_build', 'tt_build_ok', 'tt_build_fail',
  'tt_export', 'tt_share', 'tt_limit_reached', 'tt_move_request',
] as const

export type TtEvent = (typeof TT_EVENTS)[number]

export function trackTimetable(event: TtEvent, template: TimetableSetup['template'], counts: Record<string, number> = {}) {
  trackEvent(event, { template, ...counts })
}

/** How big a setup is, with no names in it. */
export const setupCounts = (setup: TimetableSetup) => ({
  days: setup.days.length,
  groups: setup.groups.length,
  people: setup.people.length,
  places: setup.places.length,
  activities: setup.activities.length,
  rules: setup.rules.length,
})
