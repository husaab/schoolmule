// src/lib/tuitionStatements.ts
//
// Finance → Tuition → Statements: the words and rules the page and the app
// share. The period is written the way the backend writes it on the PDF and
// in the email (services/finance/statements/period.js): "November 2026",
// "September to December 2026", "September 2026 to June 2027". A test on
// each side pins the same strings. The app copies this file.

import type {
  StatementDeliveryStatus,
  StatementFamilyDelivery,
  StatementFlag,
  StatementRow,
  StatementRunSummary,
  StatementScope,
  StatementTerm,
} from '@/services/types/tuitionStatements'

const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const split = (key: string): [number, number] => [Number(key.slice(0, 4)), Number(key.slice(5, 7))]

/** '2026-09' → 'September 2026'. */
export function monthLabel(key: string): string {
  const [y, m] = split(key)
  return `${MONTHS_LONG[m - 1]} ${y}`
}

/** '2026-09' → 'Sep'. */
export const monthAbbr = (key: string): string => MONTHS_SHORT[split(key)[1] - 1]

/** "November 2026", "September to December 2026", "September 2026 to June 2027". */
export function periodLabel(from: string, to: string): string {
  if (from === to) return monthLabel(from)
  const [fy, fm] = split(from)
  const [ty, tm] = split(to)
  if (fy === ty) return `${MONTHS_LONG[fm - 1]} to ${MONTHS_LONG[tm - 1]} ${ty}`
  return `${monthLabel(from)} to ${monthLabel(to)}`
}

/** "Nov 2026", "Sep–Dec 2026", "Sep 2026–Jun 2027" (chips, history). */
export function periodShortLabel(from: string, to: string): string {
  const [fy, fm] = split(from)
  const [ty, tm] = split(to)
  if (from === to) return `${MONTHS_SHORT[fm - 1]} ${fy}`
  if (fy === ty) return `${MONTHS_SHORT[fm - 1]}–${MONTHS_SHORT[tm - 1]} ${ty}`
  return `${MONTHS_SHORT[fm - 1]} ${fy}–${MONTHS_SHORT[tm - 1]} ${ty}`
}

const WHOLE = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const CENTS = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** CAD, no cents when whole (as the Tuition page writes money): $1,400 · $1,150.50. */
export function money(value: number | null | undefined): string {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) / 100 : 0
  return Number.isInteger(n) ? WHOLE.format(n) : CENTS.format(n)
}

/** CAD with cents, as the statement and its email print it: $1,150.00. */
export const moneyCents = (value: number | null | undefined): string =>
  CENTS.format(typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) / 100 : 0)

// ── The period ───────────────────────────────────────────────────────────

export interface PeriodPick {
  id: string
  label: string
  from: string
  to: string
}

/**
 * The quick picks for a school year: This month, Last month, Last 3, 4 and 6
 * months (counting this month), Year to date, the whole year, then each term.
 * "This month" is today's month inside the year; for a year that is over it
 * is the year's last month, for one not started its first. A pick that would
 * repeat an earlier one's months is left out.
 */
export function quickPicks(months: string[], currentMonth: string, terms: StatementTerm[] = []): PeriodPick[] {
  if (months.length === 0) return []
  const first = months[0]
  const last = months[months.length - 1]
  const anchor = currentMonth < first ? first : currentMonth > last ? last : currentMonth
  const at = months.indexOf(anchor)
  const back = (n: number) => months[Math.max(0, at - n + 1)]
  const picks: PeriodPick[] = [
    { id: 'this-month', label: 'This month', from: anchor, to: anchor },
    ...(at > 0 ? [{ id: 'last-month', label: 'Last month', from: months[at - 1], to: months[at - 1] }] : []),
    { id: 'last-3', label: 'Last 3 months', from: back(3), to: anchor },
    { id: 'last-4', label: 'Last 4 months', from: back(4), to: anchor },
    { id: 'last-6', label: 'Last 6 months', from: back(6), to: anchor },
    { id: 'ytd', label: 'Year to date', from: first, to: anchor },
    { id: 'year', label: 'Whole school year', from: first, to: last },
    ...terms
      .filter((t) => months.includes(t.from) && months.includes(t.to) && t.from <= t.to)
      .map((t) => ({ id: `term-${t.termId}`, label: termLabel(t), from: t.from, to: t.to })),
  ]
  const seen = new Set<string>()
  return picks.filter((p) => {
    const key = `${p.from}:${p.to}`
    // Terms always show: they are named, and a term the same as "Last 4 months" is still Term 1.
    if (seen.has(key) && !p.id.startsWith('term-')) return false
    seen.add(key)
    return true
  })
}

/** "Term 1 (Sep–Dec)". */
export function termLabel(t: Pick<StatementTerm, 'name' | 'from' | 'to'>): string {
  const range = t.from === t.to ? monthAbbr(t.from) : `${monthAbbr(t.from)}–${monthAbbr(t.to)}`
  return `${t.name} (${range})`
}

/** The pick whose months these are, if any. */
export const pickFor = (picks: PeriodPick[], from: string, to: string): PeriodPick | null =>
  picks.find((p) => p.from === from && p.to === to) ?? null

/** Where the page starts: the last period used this year, else Year to date. */
export function initialPeriod(months: string[], currentMonth: string, last: { from: string; to: string } | null): { from: string; to: string } | null {
  if (months.length === 0) return null
  if (last && months.includes(last.from) && months.includes(last.to) && last.from <= last.to) return { from: last.from, to: last.to }
  const first = months[0]
  const end = months[months.length - 1]
  return { from: first, to: currentMonth < first ? first : currentMonth > end ? end : currentMonth }
}

// ── The review list ──────────────────────────────────────────────────────

export type StatementFilter = 'all' | 'owing' | 'paid' | 'attention'

export const FILTERS: { id: StatementFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'owing', label: 'Owing' },
  { id: 'paid', label: 'Paid in full' },
  { id: 'attention', label: 'Needs attention' },
]

export function matchesFilter(row: StatementRow, filter: StatementFilter): boolean {
  switch (filter) {
    case 'owing':
      return row.included && row.status === 'owing'
    case 'paid':
      return row.included && row.status !== 'owing'
    case 'attention':
      return row.attention
    default:
      return true
  }
}

export function matchesSearch(row: StatementRow, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [row.name, ...row.students.map((s) => s.name), ...row.recipients].some((v) => v.toLowerCase().includes(q))
}

export const filterCounts = (rows: StatementRow[]): Record<StatementFilter, number> => ({
  all: rows.length,
  owing: rows.filter((r) => matchesFilter(r, 'owing')).length,
  paid: rows.filter((r) => matchesFilter(r, 'paid')).length,
  attention: rows.filter((r) => matchesFilter(r, 'attention')).length,
})

/**
 * "Owes $1,150", "Paid in full", "Credit $650", or why the family is left out.
 * With unpaid months before the period left out of the statement, it is
 * "Nothing owing for this period", as the statement itself says.
 */
export function statusText(row: Pick<StatementRow, 'included' | 'reason' | 'status' | 'owing' | 'credit'> & { flags?: StatementRow['flags'] }): string {
  if (!row.included) return row.reason === 'UNLINKED' ? 'Not included' : 'Nothing to show'
  if (row.status === 'owing') return `Owes ${money(row.owing)}`
  const earlierUnpaid = row.flags?.some((f) => f.code === 'EARLIER_BALANCE')
  if (row.status === 'credit') return `${earlierUnpaid ? 'Nothing owing for this period' : 'Paid in full'} · Credit ${money(row.credit)}`
  return earlierUnpaid ? 'Nothing owing for this period' : 'Paid in full'
}

const shortDate = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** What a flag says on the row. */
export function flagText(flag: StatementFlag): string {
  switch (flag.code) {
    case 'UNLINKED':
      return 'Not linked to a QuickBooks customer'
    case 'NOTHING_BILLED':
      return 'Nothing billed in this period'
    case 'NO_EMAIL':
      return 'No email address'
    case 'CREDIT_AND_BALANCE':
      return `Also has a credit of ${money(flag.credit)}`
    case 'ALREADY_SENT':
      return `Already sent for this period on ${shortDate(flag.sentAt)}`
    case 'EARLIER_BALANCE':
      return `${money(flag.amount)} unpaid from before ${flag.before}`
    case 'NO_ACTIVE_STUDENTS':
      return 'No current students'
    default:
      return ''
  }
}

/** Warning flags (amber) and the ones that only inform (grey). */
export const isWarningFlag = (flag: StatementFlag): boolean =>
  flag.code === 'NO_EMAIL' || flag.code === 'UNLINKED' || flag.code === 'NOTHING_BILLED' || flag.code === 'CREDIT_AND_BALANCE'

/** The families a scope sends to (hand-picked keeps the ticks as they are). */
export function scopeSelection(rows: StatementRow[], scope: StatementScope, picked: Set<string>): Set<string> {
  const sendable = rows.filter((r) => r.sendable)
  switch (scope) {
    case 'all':
      return new Set(sendable.map((r) => r.familyId))
    case 'owing':
      return new Set(sendable.filter((r) => r.status === 'owing').map((r) => r.familyId))
    case 'paid':
      return new Set(sendable.filter((r) => r.status !== 'owing').map((r) => r.familyId))
    default:
      return new Set([...picked].filter((id) => sendable.some((r) => r.familyId === id)))
  }
}

export const SCOPES: { id: StatementScope; label: string }[] = [
  { id: 'all', label: 'Everyone' },
  { id: 'owing', label: 'Only owing' },
  { id: 'paid', label: 'Only paid in full' },
  { id: 'picked', label: 'Hand-picked' },
]

export interface SelectionSummary {
  count: number
  owingCount: number
  totalOwing: number
  paidCount: number
  addresses: number
}

export function selectionSummary(rows: StatementRow[], selected: Set<string>): SelectionSummary {
  const chosen = rows.filter((r) => r.sendable && selected.has(r.familyId))
  const owing = chosen.filter((r) => r.status === 'owing')
  return {
    count: chosen.length,
    owingCount: owing.length,
    totalOwing: Math.round(owing.reduce((s, r) => s + r.owing, 0) * 100) / 100,
    paidCount: chosen.length - owing.length,
    addresses: chosen.reduce((s, r) => s + r.recipients.length, 0),
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "Send 42 statements for September to December 2026?" */
export const confirmTitle = (s: SelectionSummary, period: string): string => `Send ${plural(s.count, 'statement')} for ${period}?`

/** "30 families owe $34,500; 12 are paid in full. 61 email addresses." */
export function confirmLine(s: SelectionSummary): string {
  const owe = s.owingCount === 1 ? '1 family owes' : `${s.owingCount} families owe`
  const paid = s.paidCount === 1 ? '1 is paid in full' : `${s.paidCount} are paid in full`
  const addresses = `${plural(s.addresses, 'email address', 'email addresses')}.`
  if (!s.owingCount) return `${s.paidCount === 1 ? 'It is' : `All ${s.paidCount} are`} paid in full. ${addresses}`
  if (!s.paidCount) return `${owe} ${money(s.totalOwing)}. ${addresses}`
  return `${owe} ${money(s.totalOwing)}; ${paid}. ${addresses}`
}

/** The reviewed rows a send carries, so the server can tell if any changed. */
export const reviewedFamilies = (rows: StatementRow[], selected: Set<string>) =>
  rows.filter((r) => r.sendable && selected.has(r.familyId)).map((r) => ({ familyId: r.familyId, hash: r.hash }))

// ── The message ──────────────────────────────────────────────────────────

export const PLACEHOLDERS = ['{parent}', '{period}', '{balance sentence}', '{contact email}', '{school}'] as const

/** Placeholders in a template that aren't one of the five. */
export function unknownPlaceholders(template: string): string[] {
  const found = template.match(/\{[^{}]*\}/g) || []
  return [...new Set(found.filter((p) => !(PLACEHOLDERS as readonly string[]).includes(p.toLowerCase())))]
}

/** What is wrong with a subject or message, or null. The server checks the same. */
export function templateProblem({ subject, body }: { subject?: string; body?: string }): string | null {
  if (subject !== undefined) {
    if (!subject.trim()) return 'The subject is empty'
    if (subject.length > 200) return 'Keep the subject under 200 characters'
    if (/[\r\n]/.test(subject)) return 'The subject must be one line'
  }
  if (body !== undefined) {
    if (!body.trim()) return 'The message is empty'
    if (body.length > 5000) return 'Keep the message under 5000 characters'
  }
  for (const [name, text] of [['subject', subject], ['message', body]] as const) {
    const unknown = unknownPlaceholders(text ?? '')
    if (unknown.length) return `The ${name} has ${unknown.join(', ')}, which isn't filled in. Use ${PLACEHOLDERS.join(', ')}.`
  }
  return null
}

/** Fills the five placeholders, for the live preview under the editor. */
export function fillTemplate(template: string, values: { parent: string; period: string; balanceSentence: string; contactEmail: string; school: string }): string {
  const map: Record<string, string> = {
    parent: values.parent,
    period: values.period,
    'balance sentence': values.balanceSentence,
    'contact email': values.contactEmail,
    school: values.school,
  }
  return template.replace(/\{(parent|period|balance sentence|contact email|school)\}/gi, (_, key: string) => map[key.toLowerCase()] ?? '')
}

/** A sample balance sentence for the editor's preview. */
export const sampleBalanceSentence = (asOf: string): string => `As of ${asOf}, your balance is $1,150.00.`

// ── Delivery ─────────────────────────────────────────────────────────────

/** One family's emails: "Queued", "Sent to 2", "Didn't send" (with why), or why it was skipped. */
export function familyDeliveryLabel(f: StatementFamilyDelivery): { tone: 'muted' | 'success' | 'danger'; text: string; detail: string | null } {
  const sent = f.recipients.filter((r) => r.status === 'sent').length
  const failed = f.recipients.filter((r) => r.status === 'failed')
  switch (f.status) {
    case 'pending':
      return { tone: 'muted', text: 'Queued', detail: null }
    case 'sent':
      return { tone: 'success', text: `Sent to ${sent}`, detail: f.recipients.some((r) => r.status === 'skipped') ? f.recipients.filter((r) => r.status === 'skipped').map((r) => `${r.email}: ${r.reason || 'Not sent'}`).join('; ') : null }
    case 'failed':
      return {
        tone: 'danger',
        text: sent > 0 ? `Sent to ${sent} · ${failed.length} didn't send` : "Didn't send",
        detail: failed.map((r) => `${r.email}: ${r.error || 'Email failed'}`).join('; ') || null,
      }
    default:
      return { tone: 'muted', text: f.reason || 'Not sent', detail: null }
  }
}

/** "Emailing 42 families" while any wait, "Emailed 41 families · 1 didn't send" once out. */
export function runDeliveryLine(counts: Record<StatementDeliveryStatus, number>, cancelled = false): string {
  const toEmail = counts.pending + counts.sent + counts.failed
  const fam = (n: number) => plural(n, 'family', 'families')
  if (cancelled && counts.pending === 0) {
    return counts.sent > 0 ? `Cancelled · ${fam(counts.sent)} emailed first` : 'Cancelled before any went out'
  }
  if (toEmail === 0) return counts.skipped > 0 ? `${fam(counts.skipped)} not sent` : 'No families to email'
  const head = counts.pending > 0 ? `Emailing ${fam(toEmail)}` : `Emailed ${fam(counts.sent)}`
  return counts.failed > 0 ? `${head} · ${counts.failed} didn't send` : head
}

/** The sync is more than a day old. */
/** A send's split, leaving out a side that is zero: "3 owing $1,950, 8 paid in full". */
export const runSplit = (run: Pick<StatementRunSummary, 'owingCount' | 'totalOwing' | 'paidCount'>): string => [
  run.owingCount ? `${run.owingCount} owing ${money(run.totalOwing)}` : '',
  run.paidCount ? `${run.paidCount} paid in full` : '',
].filter(Boolean).join(', ')

export const syncIsStale = (lastSuccessAt: string | null, now: number = Date.now()): boolean =>
  !lastSuccessAt || now - new Date(lastSuccessAt).getTime() > 24 * 3600 * 1000
