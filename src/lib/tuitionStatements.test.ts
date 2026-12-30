import { describe, it, expect } from 'vitest'
import {
  confirmLine,
  confirmTitle,
  familyDeliveryLabel,
  fillTemplate,
  filterCounts,
  flagText,
  initialPeriod,
  matchesFilter,
  matchesSearch,
  money,
  moneyCents,
  periodLabel,
  periodShortLabel,
  quickPicks,
  reviewedFamilies,
  runDeliveryLine,
  runSplit,
  scopeSelection,
  selectionSummary,
  statusText,
  templateProblem,
  termLabel,
  unknownPlaceholders,
} from './tuitionStatements'
import type { StatementFamilyDelivery, StatementRow } from '@/services/types/tuitionStatements'

const MONTHS = ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06']
const TERMS = [
  { termId: 't1', name: 'Term 1', from: '2026-09', to: '2026-12' },
  { termId: 't2', name: 'Term 2', from: '2027-01', to: '2027-06' },
]

const row = (over: Partial<StatementRow> = {}): StatementRow => ({
  familyId: 'f1', name: 'Saleh family', students: [{ name: 'Omar Saleh', grade: 'Grade 4' }], recipients: ['karim@example.com'],
  status: 'owing', included: true, sendable: true, reason: null, owing: 1150, billed: 2400, paid: 1250, credit: 0, earlierBalance: 0,
  isSubsidy: false, flags: [], attention: false, hash: 'h1', ...over,
})

describe('tuition statement period', () => {
  it('writes the period as the PDF does (pinned against the backend)', () => {
    expect(periodLabel('2026-11', '2026-11')).toBe('November 2026')
    expect(periodLabel('2026-09', '2026-12')).toBe('September to December 2026')
    expect(periodLabel('2026-09', '2027-06')).toBe('September 2026 to June 2027')
    expect(periodShortLabel('2026-09', '2026-12')).toBe('Sep–Dec 2026')
    expect(periodShortLabel('2026-11', '2026-11')).toBe('Nov 2026')
    expect(periodShortLabel('2026-09', '2027-06')).toBe('Sep 2026–Jun 2027')
  })

  it('offers quick picks counted back from this month, then the terms', () => {
    const picks = quickPicks(MONTHS, '2026-12', TERMS)
    expect(picks.map((p) => [p.label, p.from, p.to])).toEqual([
      ['This month', '2026-12', '2026-12'],
      ['Last month', '2026-11', '2026-11'],
      ['Last 3 months', '2026-10', '2026-12'],
      ['Last 4 months', '2026-09', '2026-12'],
      ['Whole school year', '2026-09', '2027-06'],
      ['Term 1 (Sep–Dec)', '2026-09', '2026-12'],
      ['Term 2 (Jan–Jun)', '2027-01', '2027-06'],
    ])
  })

  it('a pick that repeats an earlier one is left out; a year that is over counts back from its last month', () => {
    const early = quickPicks(MONTHS, '2026-09')
    expect(early.map((p) => p.label)).toEqual(['This month', 'Whole school year'])
    const over = quickPicks(MONTHS, '2027-08')
    expect(over[0]).toMatchObject({ label: 'This month', from: '2027-06', to: '2027-06' })
    expect(over.find((p) => p.id === 'last-6')).toMatchObject({ from: '2027-01', to: '2027-06' })
  })

  it('term label', () => {
    expect(termLabel({ name: 'Term 1', from: '2026-09', to: '2026-12' })).toBe('Term 1 (Sep–Dec)')
    expect(termLabel({ name: 'Summer', from: '2027-06', to: '2027-06' })).toBe('Summer (Jun)')
  })

  it('starts from the last period used, else year to date', () => {
    expect(initialPeriod(MONTHS, '2026-12', { from: '2026-10', to: '2026-11' })).toEqual({ from: '2026-10', to: '2026-11' })
    expect(initialPeriod(MONTHS, '2026-12', { from: '2025-10', to: '2025-11' })).toEqual({ from: '2026-09', to: '2026-12' })
    expect(initialPeriod(MONTHS, '2026-12', null)).toEqual({ from: '2026-09', to: '2026-12' })
    expect(initialPeriod([], '2026-12', null)).toBeNull()
  })
})

describe('tuition statement review list', () => {
  const rows = [
    row(),
    row({ familyId: 'f2', name: 'Younes family', status: 'credit', owing: 0, credit: 650, recipients: ['maha@example.com', 'ali@example.com'], hash: 'h2' }),
    row({ familyId: 'f3', name: 'Nasser family', sendable: false, recipients: [], flags: [{ code: 'NO_EMAIL' }], attention: true, owing: 650, hash: 'h3' }),
    row({ familyId: 'f4', name: 'Ibrahim family', included: false, sendable: false, reason: 'UNLINKED', status: 'paid', owing: 0, flags: [{ code: 'UNLINKED' }], attention: true }),
    row({ familyId: 'f5', name: 'Haddad family', status: 'paid', owing: 0, hash: 'h5' }),
  ]

  it('filters: owing, paid in full, needs attention', () => {
    expect(rows.filter((r) => matchesFilter(r, 'owing')).map((r) => r.familyId)).toEqual(['f1', 'f3'])
    expect(rows.filter((r) => matchesFilter(r, 'paid')).map((r) => r.familyId)).toEqual(['f2', 'f5'])
    expect(rows.filter((r) => matchesFilter(r, 'attention')).map((r) => r.familyId)).toEqual(['f3', 'f4'])
    expect(filterCounts(rows)).toEqual({ all: 5, owing: 2, paid: 2, attention: 2 })
  })

  it('search reads the family, its students and its addresses', () => {
    expect(matchesSearch(rows[0], 'omar')).toBe(true)
    expect(matchesSearch(rows[1], 'ALI@')).toBe(true)
    expect(matchesSearch(rows[0], 'zzz')).toBe(false)
    expect(matchesSearch(rows[0], '  ')).toBe(true)
  })

  it('status and flag words', () => {
    expect(statusText(rows[0])).toBe('Owes $1,150')
    expect(statusText(rows[1])).toBe('Paid in full · Credit $650')
    expect(statusText(rows[4])).toBe('Paid in full')
    expect(statusText(rows[3])).toBe('Not included')
    // Unpaid months before the period left out: the period only, as the statement says.
    expect(statusText({ ...rows[4], flags: [{ code: 'EARLIER_BALANCE', amount: 125, before: 'November 2026' }] })).toBe('Nothing owing for this period')
    expect(flagText({ code: 'NO_EMAIL' })).toBe('No email address')
    expect(flagText({ code: 'EARLIER_BALANCE', amount: 700, before: 'October 2026' })).toBe('$700 unpaid from before October 2026')
    expect(flagText({ code: 'CREDIT_AND_BALANCE', credit: 100.5 })).toBe('Also has a credit of $100.50')
    expect(flagText({ code: 'ALREADY_SENT', sentAt: '2026-12-01T15:00:00Z' })).toMatch(/^Already sent for this period on Dec 1, 2026$/)
  })

  it('scopes pick only families that can be sent', () => {
    expect([...scopeSelection(rows, 'all', new Set())]).toEqual(['f1', 'f2', 'f5'])
    expect([...scopeSelection(rows, 'owing', new Set())]).toEqual(['f1'])
    expect([...scopeSelection(rows, 'paid', new Set())]).toEqual(['f2', 'f5'])
    expect([...scopeSelection(rows, 'picked', new Set(['f2', 'f3']))]).toEqual(['f2'])
  })

  it('the confirm words', () => {
    const s = selectionSummary(rows, new Set(['f1', 'f2', 'f5', 'f3']))
    expect(s).toEqual({ count: 3, owingCount: 1, totalOwing: 1150, paidCount: 2, addresses: 4 })
    expect(confirmTitle(s, 'September to December 2026')).toBe('Send 3 statements for September to December 2026?')
    expect(confirmLine(s)).toBe('1 family owes $1,150; 2 are paid in full. 4 email addresses.')
    expect(confirmLine({ ...s, owingCount: 0, totalOwing: 0, paidCount: 2, addresses: 2 })).toBe('All 2 are paid in full. 2 email addresses.')
    expect(confirmLine({ ...s, owingCount: 3, totalOwing: 1950, paidCount: 0, addresses: 1 })).toBe('3 families owe $1,950. 1 email address.')
    expect(reviewedFamilies(rows, new Set(['f1', 'f3']))).toEqual([{ familyId: 'f1', hash: 'h1' }])
  })
})

describe('tuition statement message', () => {
  it('placeholders: the five, any case; others refused', () => {
    expect(unknownPlaceholders('Dear {Parent}, {amount}')).toEqual(['{amount}'])
    expect(templateProblem({ subject: 'Tuition statement: {period} – {school}', body: 'Dear {parent},' })).toBeNull()
    expect(templateProblem({ subject: '' })).toBe('The subject is empty')
    expect(templateProblem({ body: 'Hi {name}' })).toMatch(/\{name\}/)
    expect(fillTemplate('Dear {parent}, {Balance Sentence} {contact email} {school} {period}', {
      parent: 'Karim', period: 'Nov 2026', balanceSentence: 'B.', contactEmail: 'a@b.c', school: 'S',
    })).toBe('Dear Karim, B. a@b.c S Nov 2026')
  })

  it('money', () => {
    expect(money(1150)).toBe('$1,150')
    expect(money(12.5)).toBe('$12.50')
    expect(moneyCents(1150)).toBe('$1,150.00')
  })
})

describe('tuition statement delivery', () => {
  const fam = (over: Partial<StatementFamilyDelivery>): StatementFamilyDelivery => ({
    itemId: 'i', familyId: 'f', familyName: 'F', statementStatus: 'owing', owing: 1, status: 'sent', reason: null, recipients: [], ...over,
  })
  it('a family row', () => {
    expect(familyDeliveryLabel(fam({ status: 'pending' })).text).toBe('Queued')
    expect(familyDeliveryLabel(fam({ recipients: [
      { outboxId: '1', email: 'a@x.com', status: 'sent', error: null, reason: null, sentAt: 'x', queuedAt: 'x' },
      { outboxId: '2', email: 'b@x.com', status: 'skipped', error: null, reason: 'No longer a family address', sentAt: null, queuedAt: 'x' },
    ] })) ).toEqual({ tone: 'success', text: 'Sent to 1', detail: 'b@x.com: No longer a family address' })
    expect(familyDeliveryLabel(fam({ status: 'failed', recipients: [{ outboxId: '1', email: 'a@x.com', status: 'failed', error: 'Bad', reason: null, sentAt: null, queuedAt: 'x' }] })))
      .toEqual({ tone: 'danger', text: "Didn't send", detail: 'a@x.com: Bad' })
  })
  it('a send', () => {
    expect(runDeliveryLine({ pending: 2, sent: 1, failed: 0, skipped: 0 })).toBe('Emailing 3 families')
    expect(runDeliveryLine({ pending: 0, sent: 40, failed: 1, skipped: 0 })).toBe("Emailed 40 families · 1 didn't send")
    expect(runDeliveryLine({ pending: 0, sent: 0, failed: 0, skipped: 3 }, true)).toBe('Cancelled before any went out')
    expect(runDeliveryLine({ pending: 0, sent: 2, failed: 0, skipped: 3 }, true)).toBe('Cancelled · 2 families emailed first')
    expect(runSplit({ owingCount: 3, totalOwing: 1950, paidCount: 8 })).toBe('3 owing $1,950, 8 paid in full')
    expect(runSplit({ owingCount: 0, totalOwing: 0, paidCount: 2 })).toBe('2 paid in full')
  })
})
