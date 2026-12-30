'use client'

// A staff member's own check-in today: where the day stands, the one button
// that fits it (Check in, Check out, Back in), "I'm not in today", whether
// this device is on the school Wi-Fi, and every tap with its time. The
// dashboard shows the slim version; My Attendance the full one. Marked
// absent by mistake, or in after all? "I'm here after all" checks them in.
// Opening it always asks the server again: another device may have tapped.

import { useEffect, useState } from 'react'
import {
  ArrowLeftStartOnRectangleIcon,
  ArrowRightEndOnRectangleIcon,
  ClockIcon,
  InformationCircleIcon,
  SignalSlashIcon,
  WifiIcon,
} from '@heroicons/react/24/outline'
import { Button, textareaClass } from '@/components/shared/modalKit'
import { useStaffCheckInStore, type TapOutcome } from '@/store/useStaffCheckInStore'
import { useImpersonationStore } from '@/store/useImpersonationStore'
import { useNotificationStore } from '@/store/useNotificationStore'
import { clockTime, dayFacts, networkLine, seenLine, statusLine, tapButtonLabel, tapDetail, tapLabel } from '@/lib/staffCheckIn'
import type { CheckInDay } from '@/services/types/staffCheckIn'

const TONE = {
  none: 'bg-slate-100 text-slate-600',
  in: 'bg-emerald-50 text-emerald-700',
  out: 'bg-slate-100 text-slate-700',
  absent: 'bg-rose-50 text-rose-700',
} as const

function NetworkChip({ day }: { day: CheckInDay }) {
  const line = networkLine(day)
  if (!line) return null
  const Icon = line.tone === 'warn' ? SignalSlashIcon : line.tone === 'info' ? InformationCircleIcon : WifiIcon
  const tone = line.tone === 'good' ? 'text-emerald-700 bg-emerald-50' : line.tone === 'info' ? 'text-sky-800 bg-sky-50' : 'text-amber-800 bg-amber-50'
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium ${tone}`}>
      <Icon className="h-3.5 w-3.5 flex-shrink-0" />
      {line.text}
    </span>
  )
}

export default function CheckInCard({ userId, slim = false }: { userId: string; slim?: boolean }) {
  const { day, loading, error, busy, load, tap, absent } = useStaffCheckInStore()
  const previewing = useImpersonationStore((s) => !!s.session)
  const notify = useNotificationStore((s) => s.showNotification)
  const [absentOpen, setAbsentOpen] = useState(false)
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    // The dashboard loads the day itself just before the slim card mounts.
    if (userId) void load(userId, !slim)
  }, [userId, load, slim])

  if (!day) {
    if (loading || slim) return null
    return error ? (
      <div className="mb-6 rounded-2xl border border-slate-100 bg-white px-5 py-4 text-sm text-slate-500">
        {error}{' '}
        <button type="button" onClick={() => load(userId, true)} className="font-medium text-cyan-700 hover:underline cursor-pointer">Try again</button>
      </div>
    ) : null
  }
  // Nothing to do on a closed day with no taps (weekends, breaks, summer).
  if (!day.schoolDay && day.summary.taps.length === 0) return null

  const { summary } = day
  const done = (outcome: TapOutcome) => {
    if (outcome.ok) {
      setProblem(null)
      setAbsentOpen(false)
      notify(outcome.message, 'success')
    } else if (outcome.unavailable) {
      setProblem(null)
      setAbsentOpen(false)
      notify(outcome.message, 'info')
    } else if (outcome.message) setProblem(outcome.message)
  }
  const mainAction = async () => done(await tap(day.nextAction))
  const MainIcon = day.nextAction === 'out' ? ArrowLeftStartOnRectangleIcon : ArrowRightEndOnRectangleIcon
  const showAbsent = day.canMarkAbsent && !day.unavailable && summary.status === 'none'
  const taps = summary.taps.filter((t) => t.state !== 'removed')

  // A read-only school takes no check-in: the day stands as it is, with nothing to press.
  const button = day.unavailable ? null : (
    <Button
      variant={day.nextAction === 'out' || summary.status === 'absent' ? 'secondary' : 'primary'}
      onClick={mainAction}
      loading={busy}
      disabled={previewing}
      className={slim ? '' : 'w-full sm:w-auto'}
    >
      {!busy && <MainIcon className="h-4 w-4" />}
      {tapButtonLabel(day)}
    </Button>
  )

  // On the dashboard "Not checked in yet" asks for one, so it goes too.
  if (slim && day.unavailable && summary.status === 'none') return null
  if (slim) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium ${TONE[summary.status]}`}>
          <ClockIcon className="h-4 w-4" />
          {statusLine(summary)}
        </span>
        {button}
        {problem && <span className="text-sm text-rose-600" role="alert">{problem}</span>}
      </div>
    )
  }

  return (
    <section className="mb-6 rounded-2xl border border-slate-100 bg-white shadow-sm" aria-label="Your check-in today">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900">{statusLine(summary)}</h2>
          <p className="text-sm text-slate-500">{dayFacts(day)}</p>
          {summary.absentNote && <p className="text-sm text-slate-500">Note: {summary.absentNote}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            <NetworkChip day={day} />
            {day.seen && <span className="inline-flex items-center rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-500">{seenLine(day.seen)}</span>}
          </div>
        </div>
        {button && <div className="flex-shrink-0">{button}</div>}
      </div>

      {problem && <p className="px-5 pb-3 text-sm text-rose-600" role="alert">{problem}</p>}

      {showAbsent && !previewing && (
        <div className="border-t border-slate-100 px-5 py-3">
          {absentOpen ? (
            <div className="space-y-3">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note for the office (optional), e.g. Sick today"
                rows={2}
                maxLength={300}
                className={textareaClass}
                aria-label="Note for the office"
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setAbsentOpen(false)} disabled={busy}>Cancel</Button>
                <Button variant="danger" loading={busy} onClick={async () => done(await absent(note.trim() || null))}>
                  Mark me absent today
                </Button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setAbsentOpen(true)} className="text-sm font-medium text-slate-500 hover:text-slate-800 cursor-pointer">
              I&apos;m not in today
            </button>
          )}
        </div>
      )}

      {taps.length > 0 && (
        <ul className="divide-y divide-slate-50 border-t border-slate-100 px-5 py-2" aria-label="Today's taps">
          {taps.map((t) => (
            <li key={t.id} className="flex items-baseline gap-3 py-2 text-sm">
              <span className={`w-20 flex-shrink-0 tabular-nums ${t.state === 'counted' ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                {clockTime(t.at)}
              </span>
              <span className={t.state === 'counted' ? 'text-slate-700' : 'text-slate-400'}>
                {tapLabel(t)}
                {tapDetail(t) && <span className="block text-xs text-slate-400">{tapDetail(t)}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {day.networkCheck && (
        <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-400">
          Times are kept as they happened. If one is wrong, ask the office to fix it.
        </p>
      )}
    </section>
  )
}
