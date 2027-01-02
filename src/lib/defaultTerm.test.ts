import { describe, it, expect } from 'vitest'
import { defaultTermId } from './defaultTerm'

const term = (termId: string, startDate: string, endDate: string, isActive = false) => ({ termId, startDate, endDate, isActive })
// Newest first, as the server lists them.
const TERMS = [term('t2', '2027-02-01T05:00:00.000Z', '2027-06-30'), term('t1', '2026-09-02', '2027-01-31', true)]
const noneActive = TERMS.map((t) => ({ ...t, isActive: false }))

describe('defaultTermId', () => {
  it("is the school's current term, whatever today is", () => {
    expect(defaultTermId(TERMS, '', '2027-03-01')).toBe('t1')
  })

  it('keeps a term that was picked while the list still has it', () => {
    expect(defaultTermId(TERMS, 't2', '2026-10-01')).toBe('t2')
    expect(defaultTermId(TERMS, 'gone', '2026-10-01')).toBe('t1')
  })

  it('with no current term: the one today is in, else the next, else the last', () => {
    expect(defaultTermId(noneActive, '', '2027-03-01')).toBe('t2')
    expect(defaultTermId(noneActive, '', '2026-08-01')).toBe('t1')
    expect(defaultTermId(noneActive, '', '2027-08-01')).toBe('t2')
  })

  it('is nothing when the school has no terms', () => {
    expect(defaultTermId([], 't1')).toBe('')
  })
})
