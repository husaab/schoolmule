// src/lib/defaultTerm.ts
// The term a new class starts in, so nobody has to pick it: the school's
// current one. Tested in defaultTerm.test.ts.

import { torontoToday } from '@/lib/bellTimes'

interface TermLike {
  termId: string
  /** YYYY-MM-DD, or the API's timestamp of that day. */
  startDate: string
  endDate: string
  isActive: boolean
}

const day = (value: string) => String(value ?? '').slice(0, 10)

/**
 * `current` while the list still has it, else the current term, else the one
 * today is in, else the next to start, else the last one. '' with no terms.
 */
export function defaultTermId(terms: readonly TermLike[], current = '', today = torontoToday()): string {
  if (terms.some((t) => t.termId === current)) return current
  const inOrder = [...terms].sort((a, b) => day(a.startDate).localeCompare(day(b.startDate)))
  const pick = inOrder.find((t) => t.isActive) ?? inOrder.find((t) => day(t.endDate) >= today) ?? inOrder.at(-1)
  return pick?.termId ?? ''
}
