// The owner's list of free timetable generator workspaces: order, filters and words.
// Pure: the app copies this file.

import type { TimetableLead } from '@/services/types/observeTimetable'
import { plural } from './timetable/text'

/** Every field the leads page shows. A workspace's setup is never one of them. */
export const LEAD_FIELDS: (keyof TimetableLead)[] = [
  'id', 'orgName', 'contactName', 'role', 'email', 'template', 'runsUsed', 'scheduleCount',
  'marketingConsent', 'moveRequestedAt', 'wantMoreAt', 'createdAt', 'lastActiveAt',
]

export type LeadFilter = 'all' | 'move' | 'more'

export const LEAD_FILTERS: { key: LeadFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'move', label: 'Asked to move' },
  { key: 'more', label: 'Wants more' },
]

const time = (iso: string | null) => (iso ? Date.parse(iso) || 0 : 0)

/** The leads the filter keeps, newest first. */
export function leadsShown(leads: TimetableLead[], filter: LeadFilter): TimetableLead[] {
  return leads
    .filter((l) => (filter === 'move' ? !!l.moveRequestedAt : filter === 'more' ? !!l.wantMoreAt : true))
    .sort((a, b) => time(b.createdAt) - time(a.createdAt))
}

/** "Imported 3 timetables as drafts". */
export function importedLine(count: number): string {
  if (count <= 0) return 'Imported the setup. This workspace had no timetables to bring in.'
  return count === 1 ? 'Imported 1 timetable as a draft' : `Imported ${plural(count, 'timetable', 'timetables')} as drafts`
}

const TEMPLATES: Record<string, string> = { school: 'School', camp: 'Camp', event: 'Event', league: 'League' }

export const templateLabel = (template: string | null): string => (template ? TEMPLATES[template] ?? template : '')
