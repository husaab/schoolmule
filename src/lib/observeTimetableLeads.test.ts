import { describe, expect, it } from 'vitest'
import { LEAD_FIELDS, importedLine, leadsShown, templateLabel } from './observeTimetableLeads'
import type { TimetableLead } from '@/services/types/observeTimetable'

const lead = (over: Partial<TimetableLead>): TimetableLead => ({
  id: 'w',
  orgName: 'Maple Grove Academy',
  contactName: 'Test Teacher',
  role: 'principal',
  email: 'test@example.test',
  template: 'school',
  runsUsed: 1,
  scheduleCount: 3,
  marketingConsent: false,
  moveRequestedAt: null,
  wantMoreAt: null,
  createdAt: '2026-12-01T10:00:00Z',
  lastActiveAt: '2026-12-02T10:00:00Z',
  ...over,
})

const list = [
  lead({ id: 'old', createdAt: '2026-11-01T10:00:00Z', moveRequestedAt: '2026-11-02T10:00:00Z' }),
  lead({ id: 'new', createdAt: '2026-12-20T10:00:00Z', wantMoreAt: '2026-12-21T10:00:00Z' }),
  lead({ id: 'mid', createdAt: '2026-12-01T10:00:00Z' }),
]

describe('leadsShown', () => {
  it('puts the newest first', () => {
    expect(leadsShown(list, 'all').map((l) => l.id)).toEqual(['new', 'mid', 'old'])
  })

  it('narrows to the leads that asked to move, or that want more', () => {
    expect(leadsShown(list, 'move').map((l) => l.id)).toEqual(['old'])
    expect(leadsShown(list, 'more').map((l) => l.id)).toEqual(['new'])
  })

  it('does not change the list it was given', () => {
    const before = list.map((l) => l.id)
    leadsShown(list, 'all')
    expect(list.map((l) => l.id)).toEqual(before)
  })
})

describe('the words', () => {
  it('says what an import made', () => {
    expect(importedLine(3)).toBe('Imported 3 timetables as drafts')
    expect(importedLine(1)).toBe('Imported 1 timetable as a draft')
    expect(importedLine(0)).toBe('Imported the setup. This workspace had no timetables to bring in.')
  })

  it('names each template', () => {
    expect(['school', 'camp', 'event', 'league', 'other'].map(templateLabel)).toEqual(['School', 'Camp', 'Event', 'League', 'other'])
  })

  it('shows only the fields agreed for this page, never the setup', () => {
    expect(LEAD_FIELDS).toEqual([
      'id', 'orgName', 'contactName', 'role', 'email', 'template', 'runsUsed', 'scheduleCount',
      'marketingConsent', 'moveRequestedAt', 'wantMoreAt', 'createdAt', 'lastActiveAt',
    ])
  })
})
