// Staff check-in: the words and times every check-in surface shows (the
// card, the dashboard prompt, the office's board and fix window). The app
// copies this file unchanged. Pure.

import type { CheckInAction, CheckInDay, CheckInTap, DaySummary, SeenAtSchool, TapNetwork, WifiFree } from '@/services/types/staffCheckIn'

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
  day.nextAction === 'out' ? 'Check out' : day.summary.status === 'out' ? 'Back in' : 'Check in'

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
export function networkLine(day: Pick<CheckInDay, 'networkCheck' | 'onSchoolNetwork' | 'wifiFree'>): { text: string; tone: 'good' | 'warn' | 'info' } | null {
  if (!day.networkCheck) return null
  if (day.onSchoolNetwork) return { text: 'On the school Wi-Fi', tone: 'good' }
  if (day.wifiFree) return { text: wifiFreeLine(day.wifiFree), tone: 'info' }
  return { text: 'Not on the school Wi-Fi. Connect to it to check in.', tone: 'warn' }
}

/** "Wi-Fi not needed today: Internet is down" */
export const wifiFreeLine = (free: WifiFree): string => `Wi-Fi not needed today${free.reason ? `: ${free.reason}` : ''}`

export const seenLine = (seen: SeenAtSchool | null): string => (seen ? `Seen at school from ${clockTime(seen.firstSeen)}` : '')

/** Should the dashboard ask "check in?" when the page opens? */
export const shouldPromptCheckIn = (day: CheckInDay | null): boolean =>
  !!day && day.scheduled && day.summary.status === 'none' && day.canTapHere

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
