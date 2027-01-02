import { beforeEach, describe, expect, it, vi } from 'vitest'

const trackEvent = vi.hoisted(() => vi.fn())
vi.mock('@/components/marketing/film/filmEvents', () => ({ trackEvent }))

import { TT_EVENTS, setupCounts, trackTimetable } from './analytics'
import { mapleSetup } from '@/test/timetableFixtures'

beforeEach(() => trackEvent.mockReset())

describe('timetable analytics', () => {
  it('has the ten events the spec asks for', () => {
    expect(TT_EVENTS).toEqual([
      'tt_describe', 'tt_read', 'tt_question_answered', 'tt_build', 'tt_build_ok', 'tt_build_fail',
      'tt_export', 'tt_share', 'tt_limit_reached', 'tt_move_request',
    ])
  })

  it('sends the template and counts, nothing else', () => {
    trackTimetable('tt_read', 'school', { groups: 2, rules: 0 })
    expect(trackEvent).toHaveBeenCalledWith('tt_read', { template: 'school', groups: 2, rules: 0 })
  })

  it('counts a setup without a single name in it', () => {
    const counts = setupCounts(mapleSetup())
    expect(counts).toEqual({ days: 2, groups: 2, people: 2, places: 1, activities: 2, rules: 0 })
    expect(JSON.stringify(counts)).not.toMatch(/Teacher|Grade|Math/)
  })
})
