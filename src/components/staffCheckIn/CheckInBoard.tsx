'use client'

// Staff Attendance → Check-ins: one day, everyone on staff, with when they
// checked in and out, how long they were at school, lateness, refused tries
// and "seen at school". A row opens the fix window. Today by default; step
// back through past days (never forward).

import { useCallback, useEffect, useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, ExclamationTriangleIcon, InformationCircleIcon, UsersIcon, WifiIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import { getCheckInBoard } from '@/services/staffCheckInService'
import type { BoardPerson, CheckInBoard as Board } from '@/services/types/staffCheckIn'
import {
  boardCounts,
  boardStatus,
  clockTime,
  dayLabel,
  durationLabel,
  lateLabel,
  shiftDay,
  wifiFreeLine,
  type BoardTone,
} from '@/lib/staffCheckIn'

const TONE: Record<BoardTone, string> = {
  good: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-800',
  bad: 'bg-rose-50 text-rose-700',
  muted: 'bg-slate-100 text-slate-500',
}

interface Props {
  /** 'YYYY-MM-DD', or null for today. */
  date: string | null
  onDateChange: (date: string | null) => void
  /** Only this person (the page's staff filter). */
  teacherId: string | null
  onOpenPerson: (person: BoardPerson, date: string) => void
  onOpenSettings: () => void
  /** Bumped after a fix, so the list reads again. */
  version: number
}

export default function CheckInBoard({ date, onDateChange, teacherId, onOpenPerson, onOpenSettings, version }: Props) {
  const [board, setBoard] = useState<Board | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setBoard(await getCheckInBoard(date ?? undefined))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load check-ins')
    } finally {
      setLoading(false)
    }
  }, [date])

  useEffect(() => {
    void load()
  }, [load, version])

  const shown = board ? (teacherId ? board.people.filter((p) => p.userId === teacherId) : board.people) : []
  const counts = board ? boardCounts(shown, board.schoolDay) : null
  const isToday = !!board && board.date === board.today

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => board && onDateChange(shiftDay(board.date, -1))}
            disabled={!board}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:opacity-40"
            aria-label="Day before"
          >
            <ChevronLeftIcon className="h-4 w-4" />
          </button>
          <span className="min-w-[7.5rem] text-center text-sm font-semibold text-slate-800">
            {board ? (isToday ? `Today, ${dayLabel(board.date).split(', ')[1]}` : dayLabel(board.date)) : date ? dayLabel(date) : 'Today'}
          </span>
          <button
            type="button"
            onClick={() => board && onDateChange(shiftDay(board.date, 1) === board.today ? null : shiftDay(board.date, 1))}
            disabled={!board || isToday}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer disabled:opacity-40"
            aria-label="Day after"
          >
            <ChevronRightIcon className="h-4 w-4" />
          </button>
          {board && !isToday && (
            <button type="button" onClick={() => onDateChange(null)} className="ml-1 rounded-lg px-2 py-1 text-xs font-medium text-cyan-700 hover:bg-cyan-50 cursor-pointer">
              Today
            </button>
          )}
        </div>
        {counts && board?.schoolDay && (
          <p className="text-sm text-slate-500">
            <span className="font-medium text-emerald-700">{counts.in} in</span>
            {' · '}
            <span className={counts.notIn ? 'font-medium text-amber-700' : ''}>{counts.notIn} {isToday ? 'not in yet' : 'no check-in'}</span>
            {' · '}
            {counts.absent} absent
            {counts.late > 0 && <> · {counts.late} late</>}
          </p>
        )}
      </div>

      {board && !board.networkCheck && (
        <div className="flex flex-wrap items-center gap-3 border-b border-amber-100 bg-amber-50/60 px-4 py-2.5 text-sm text-amber-900 sm:px-5">
          <WifiIcon className="h-4 w-4 flex-shrink-0 text-amber-600" />
          <span className="flex-1">Check-ins aren&apos;t limited to the school Wi-Fi yet. Add the school network in Check-in settings while you&apos;re at school.</span>
          <button type="button" onClick={onOpenSettings} className="font-medium text-amber-900 underline underline-offset-2 cursor-pointer">
            Check-in settings
          </button>
        </div>
      )}
      {board?.wifiFree && (
        <div className="flex items-center gap-3 border-b border-sky-100 bg-sky-50/70 px-4 py-2.5 text-sm text-sky-900 sm:px-5">
          <InformationCircleIcon className="h-4 w-4 flex-shrink-0 text-sky-500" />
          {wifiFreeLine(board.wifiFree).replace('today', isToday ? 'today' : 'this day')}. Check-ins were taken from anywhere.
        </div>
      )}

      {loading && !board ? (
        <div className="flex justify-center py-16">
          <Spinner size="lg" />
        </div>
      ) : error ? (
        <EmptyState
          icon={ExclamationTriangleIcon}
          iconClassName="text-rose-300"
          title="Could not load check-ins"
          description={error}
          action={
            <button type="button" onClick={load} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              Try again
            </button>
          }
        />
      ) : board && shown.length === 0 ? (
        <EmptyState icon={UsersIcon} title="No staff to show" description="Staff appear here once their accounts are approved." />
      ) : board ? (
        <>
        <div className="hidden items-center gap-4 border-b border-slate-100 px-5 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 sm:flex" aria-hidden="true">
          <span className="flex-1">Staff member</span>
          <span className="w-20">In</span>
          <span className="w-20">Out</span>
          <span className="w-24">At school</span>
          <span className="w-28">Status</span>
        </div>
        <ul className={`divide-y divide-slate-100 ${loading ? 'opacity-60' : ''}`}>
          {shown.map((p) => {
            const status = boardStatus(p, board)
            const s = p.summary
            const flags = [
              s.checkedInAt && s.minutesLate ? lateLabel(s.minutesLate) : null,
              s.refusedCount ? `${s.refusedCount} refused ${s.refusedCount === 1 ? 'try' : 'tries'}` : null,
              s.corrected ? 'Changed by the office' : null,
            ].filter(Boolean)
            return (
              <li key={p.userId}>
                <button
                  type="button"
                  onClick={() => onOpenPerson(p, board.date)}
                  className="flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-slate-50 cursor-pointer sm:flex-row sm:items-center sm:gap-4 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{p.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {p.expected.label ? `Expected ${p.expected.label}` : 'No start time'}
                      {p.seen ? ` · Seen at school ${clockTime(p.seen.firstSeen)}–${clockTime(p.seen.lastSeen)}` : ''}
                      {s.absentNote ? ` · ${s.absentNote}` : ''}
                    </p>
                    {flags.length > 0 && <p className="truncate text-xs text-amber-700">{flags.join(' · ')}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums sm:justify-end">
                    <span className="w-20 text-slate-700">{s.checkedInAt ? clockTime(s.checkedInAt) : '—'}</span>
                    <span className="w-20 text-slate-700">{s.checkedOutAt ? clockTime(s.checkedOutAt) : '—'}</span>
                    <span className="w-24 text-slate-500">{s.minutesAtSchool ? durationLabel(s.minutesAtSchool) : ''}</span>
                    <span className="sm:w-28"><span className={`inline-flex rounded-lg px-2 py-1 text-xs font-medium ${TONE[status.tone]}`}>{status.label}</span></span>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
        </>
      ) : null}
    </div>
  )
}
