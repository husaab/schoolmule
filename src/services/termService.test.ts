import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatTermDateRange } from './termService'
import type { TermPayload } from './types/term'

// A term's dates are DATE columns, which the server sends as UTC midnight.
// Read as a moment, that is the evening before in Ontario.
const term = { name: 'Term 1', startDate: '2026-09-02T00:00:00.000Z', endDate: '2027-01-29T00:00:00.000Z' } as TermPayload

describe('formatTermDateRange', () => {
  beforeEach(() => void vi.stubEnv('TZ', 'America/Toronto'))
  afterEach(() => void vi.unstubAllEnvs())

  it('shows the days the school picked', () => {
    expect(formatTermDateRange(term)).toBe('Sep 2, 2026 - Jan 29, 2027')
  })

  it('reads a plain date the same way', () => {
    expect(formatTermDateRange({ ...term, startDate: '2026-09-02', endDate: '2027-01-29' })).toBe('Sep 2, 2026 - Jan 29, 2027')
  })
})
