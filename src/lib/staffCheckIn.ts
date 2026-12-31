// Staff check-in: the words and times every check-in surface shows (the
// card, the dashboard prompt, the office's board and fix window). The app
// copies this file unchanged. Pure.

import type {
  BoardPerson, CheckInAction, CheckInDay, CheckInTap, DaySummary, SchoolExpectedRule, SeenAtSchool, TapNetwork, WifiFree,
} from '@/services/types/staffCheckIn'

export const SCHOOL_ZONE = 'America/Toronto'

/** An instant as school time: "8:05 a.m." */
export function clockTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_ZONE, hour: 'numeric', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso))
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return `${h % 12 || 12}:${m} ${h < 12 ? 'a.m.' : 'p.m.'}`
}

/** An instant as a 24-hour school time, for a time input: "08:05". */
export function inputTime(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso))
  return `${parts.find((p) => p.type === 'hour')?.value ?? '00'}:${parts.find((p) => p.type === 'minute')?.value ?? '00'}`
}

/** "08:30" -> "8:30 a.m." */
export function hhmmLabel(hhmm: string | null | undefined): string {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`
}

/** 445 -> "7 h 25 min"; 45 -> "45 min". */
export function durationLabel(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return ''
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** "On time" or "12 min late"; empty when there's nothing to compare. */
export function lateLabel(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return ''
  return minutes === 0 ? 'On time' : `${durationLabel(minutes)} late`
}

export const ACTION_LABEL: Record<CheckInAction, string> = { in: 'Checked in', out: 'Checked out', absent: 'Absent' }

/** The main button: Check out while in; Back in after checking out; else Check in. */
export const tapButtonLabel = (day: Pick<CheckInDay, 'nextAction' | 'summary'>): string =>
  day.nextAction === 'out'
    ? 'Check out'
    : day.summary.status === 'out'
      ? 'Back in'
      : day.summary.status === 'absent'
        ? "I'm here after all"
        : 'Check in'

/** One line on where the day stands. */
export function statusLine(summary: DaySummary): string {
  switch (summary.status) {
    case 'in':
      return `Checked in at ${clockTime(summary.taps.filter((t) => t.state === 'counted' && t.action === 'in').at(-1)?.at)}`
    case 'out':
      return `Checked out at ${clockTime(summary.checkedOutAt)}`
    case 'absent':
      return 'Absent today'
    default:
      return 'Not checked in yet'
  }
}

/** Where this device stands with the school network, or null when the school doesn't check. */
export function networkLine(day: Pick<CheckInDay, 'networkCheck' | 'onSchoolNetwork' | 'wifiFree' | 'unavailable'>): { text: string; tone: 'good' | 'warn' | 'info' } | null {
  // No tap is taken anywhere, so where they stand says nothing.
  if (!day.networkCheck || day.unavailable) return null
  if (day.onSchoolNetwork) return { text: 'On the school Wi-Fi', tone: 'good' }
  if (day.wifiFree) return { text: wifiFreeLine(day.wifiFree), tone: 'info' }
  return { text: 'Not on the school Wi-Fi. Connect to it to check in.', tone: 'warn' }
}

/** "Wi-Fi not needed today: Internet is down" ("this day" for a past one). */
export const wifiFreeLine = (free: WifiFree, isToday = true): string =>
  `Wi-Fi not needed ${isToday ? 'today' : 'this day'}${free.reason ? `: ${free.reason}` : ''}`

/** Under "Wi-Fi not needed today" on a staff member's card and prompt. */
export const wifiFreeDetail = (free: WifiFree): string => `${free.reason ? `${free.reason}. ` : ''}You can check in from anywhere.`

export const seenLine = (seen: SeenAtSchool | null): string => (seen ? `Seen at school from ${clockTime(seen.firstSeen)}` : '')

/** Should the dashboard ask "check in?" when the page opens? */
export const shouldPromptCheckIn = (day: CheckInDay | null): boolean =>
  !!day && !day.unavailable && day.scheduled && day.summary.status === 'none' && day.canTapHere

/** A tap's main words: "Checked in", or "Tried to check in" for a refused one. */
export const tapLabel = (tap: Pick<CheckInTap, 'state' | 'action'>): string =>
  tap.state === 'refused' ? `Tried to ${tap.action === 'in' ? 'check in' : 'check out'}` : ACTION_LABEL[tap.action]

/** The quiet line under a staff member's own status: expected time, lateness, time at school. */
export function dayFacts(day: Pick<CheckInDay, 'expected' | 'summary' | 'scheduled'>): string {
  const s = day.summary
  return [
    day.expected.time ? `Expected in at ${hhmmLabel(day.expected.time)}` : null,
    s.checkedInAt ? lateLabel(s.minutesLate) : null,
    s.minutesAtSchool ? `${durationLabel(s.minutesAtSchool)} at school` : null,
    day.scheduled ? null : 'Not one of your work days',
  ].filter(Boolean).join(' · ')
}

/** The office's line about one person's day: their expected time and its rule, lateness, time at school, pay record. */
export function personFacts(person: Pick<BoardPerson, 'expected' | 'summary' | 'payStatus'>): string {
  const s = person.summary
  return [
    person.expected.label ? `Expected ${person.expected.label} (${person.expected.ruleLabel.toLowerCase()})` : 'No start time',
    s.checkedInAt ? lateLabel(s.minutesLate) : null,
    s.minutesAtSchool ? `${durationLabel(s.minutesAtSchool)} at school` : null,
    person.payStatus ? `Pay record: ${person.payStatus === 'PRESENT' ? 'present' : 'absent'}` : null,
  ].filter(Boolean).join(' · ')
}

/**
 * After the office removed the tap behind the pay record (the only check-in,
 * or the absence), say where to change it: check-in never clears a pay
 * record on its own.
 */
export function payRecordNote(person: Pick<BoardPerson, 'summary' | 'payStatus'>): string | null {
  const s = person.summary
  if (!s.corrected || s.checkedInAt) return null
  const where = 'Change it in the Pay period or Month view if that is wrong.'
  if (person.payStatus === 'PRESENT') return `The pay record still says present. ${where}`
  if (person.payStatus === 'ABSENT' && s.status !== 'absent') return `The pay record still says absent. ${where}`
  return null
}

export const TAP_STATE_LABEL: Record<CheckInTap['state'], string> = {
  counted: '',
  refused: 'Refused: not on the school Wi-Fi',
  replaced: 'Changed by the office',
  removed: 'Removed by the office',
}

export const NETWORK_LABEL: Record<TapNetwork, string> = {
  school: 'School Wi-Fi',
  waived: 'Wi-Fi not needed that day',
  refused: 'Not on the school Wi-Fi',
  not_checked: '',
}

/** The quiet second line under a tap: what became of it, and from where. */
export function tapDetail(tap: CheckInTap): string {
  const parts: string[] = []
  if (tap.state !== 'counted') parts.push(TAP_STATE_LABEL[tap.state])
  else if (tap.network === 'waived') parts.push(NETWORK_LABEL.waived)
  if (tap.office) parts.push(`Office${tap.office.by ? ` (${tap.office.by})` : ''}: ${tap.office.reason}`)
  else if (tap.note) parts.push(tap.note)
  if (tap.fixedBy) parts.push(tap.fixedBy.reason)
  return parts.join(' · ')
}

/** How long between "seen" pings from one open SchoolMule. */
export const SEEN_PING_EVERY_MS = 10 * 60 * 1000

// ─── The office's list for a day ───────────────────────────────────────

export type BoardTone = 'good' | 'warn' | 'bad' | 'muted'

/** One person's state for the office's list: a short label and its colour. */
export function boardStatus(
  person: { scheduled: boolean; summary: DaySummary },
  board: { date: string; today: string; schoolDay: boolean },
): { label: string; tone: BoardTone } {
  const s = person.summary
  const isToday = board.date === board.today
  if (s.status === 'absent') return { label: 'Absent', tone: 'bad' }
  if (s.status === 'in') {
    return isToday && !s.missingCheckOut
      ? { label: `In since ${clockTime(s.taps.filter((t) => t.state === 'counted' && t.action === 'in').at(-1)?.at)}`, tone: 'good' }
      : { label: 'No check-out', tone: 'warn' }
  }
  if (s.status === 'out') return { label: `Left at ${clockTime(s.checkedOutAt)}`, tone: 'muted' }
  if (!board.schoolDay || !person.scheduled) return { label: 'Not working', tone: 'muted' }
  return { label: isToday ? 'Not in yet' : 'No check-in', tone: 'warn' }
}

export interface BoardCounts {
  in: number
  notIn: number
  absent: number
  late: number
}

/** The strip above the list: who is in, not in yet, absent and late. */
export function boardCounts(people: { scheduled: boolean; summary: DaySummary }[], schoolDay: boolean): BoardCounts {
  const counts: BoardCounts = { in: 0, notIn: 0, absent: 0, late: 0 }
  for (const p of people) {
    const s = p.summary
    if (s.status === 'absent') counts.absent += 1
    else if (s.status === 'in' || s.status === 'out') counts.in += 1
    else if (schoolDay && p.scheduled) counts.notIn += 1
    if ((s.minutesLate ?? 0) > 0) counts.late += 1
  }
  return counts
}

/** "Mon, Dec 14" for a 'YYYY-MM-DD' day. */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)))
}

/** "Dec 14" or "Dec 14 – Dec 16" for a run of Wi-Fi-free days. */
export function rangeLabel(start: string, end: string): string {
  return start === end ? dayLabel(start) : `${dayLabel(start)} – ${dayLabel(end)}`
}

/** A 'YYYY-MM-DD' day moved by n days. */
export function shiftDay(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** What stands out on the office's row: lateness, refused tries, office changes. */
export function boardFlags(summary: DaySummary): string[] {
  return [
    summary.checkedInAt && summary.minutesLate ? lateLabel(summary.minutesLate) : null,
    summary.refusedCount ? `${summary.refusedCount} refused ${summary.refusedCount === 1 ? 'try' : 'tries'}` : null,
    summary.corrected ? 'Changed by the office' : null,
  ].filter((f): f is string => !!f)
}

// ─── Settings and export ───────────────────────────────────────────────

/** The school's rule for when staff are expected in, as the settings offer it. */
export const expectedRuleOptions = (workDayStart: string | null): { value: SchoolExpectedRule; label: string; hint: string }[] => [
  { value: 'school_start', label: `School start time${workDayStart ? ` (${hhmmLabel(workDayStart)})` : ''}`, hint: 'From the pay schedule.' },
  { value: 'fixed', label: 'A set time', hint: 'The same for everyone.' },
  { value: 'first_class', label: 'Their first class', hint: 'From the published timetable. On a day without a class, the school start time.' },
]

/** What removing a saved network does. */
export const removeNetworkNote = (isLast: boolean): string =>
  isLast ? 'It is the last one, so check-ins will be taken from anywhere again.' : 'Check-ins from it will be refused.'

/** Asked before a saved network is removed. */
export const removeNetworkQuestion = (label: string, isLast: boolean): string => `Remove ${label}? ${removeNetworkNote(isLast)}`

/**
 * Under the saved networks. A school's Wi-Fi can reach SchoolMule by two
 * addresses (IPv4 and IPv6), and a device only shows the one it uses.
 */
export const NETWORK_HELP =
  "A school's connection can have two addresses (older and newer devices). If someone at school is told they're not on the Wi-Fi, open these settings on their device and add the network they're on."

export type ExportChoice = 'xlsx' | 'days' | 'taps'

export const EXPORT_CHOICES: { value: ExportChoice; label: string; hint: string }[] = [
  { value: 'xlsx', label: 'Excel', hint: 'Two sheets: one row per person per day, and every tap.' },
  { value: 'days', label: 'CSV: days', hint: 'One row per person per day.' },
  { value: 'taps', label: 'CSV: every tap', hint: 'One row per tap, refused tries and office fixes included.' },
]

/** The export's quick ranges: the pay period on screen (if any), this month so far, last month. The first is the default. */
export function exportPresets(today: string, period: { startDate: string; endDate: string } | null): { label: string; from: string; to: string }[] {
  const monthStart = `${today.slice(0, 7)}-01`
  const lastMonthEnd = shiftDay(monthStart, -1)
  return [
    ...(period ? [{ label: 'Pay period', from: period.startDate, to: period.endDate > today ? today : period.endDate }] : []),
    { label: 'This month', from: monthStart, to: today },
    { label: 'Last month', from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
  ]
}

/** An error's own sentence, or ours. */
export const errorText = (err: unknown, fallback: string): string => (err instanceof Error && err.message ? err.message : fallback)
