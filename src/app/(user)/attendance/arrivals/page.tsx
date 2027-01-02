'use client'

// Arrivals and pickups: the office's log of one day. Who came in late, who
// left early, who came back, and who families said is still to come or go.
// The day lives in the URL (?date=; today is left out).

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDownTrayIcon, ClockIcon, ExclamationTriangleIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import ExportSignInsModal from '@/components/attendance/arrivals/ExportSignInsModal'
import SignInModal, { type SignInStart } from '@/components/attendance/arrivals/SignInModal'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import DayStepper from '@/components/shared/DayStepper'
import SearchField from '@/components/shared/SearchField'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import PageSection from '@/components/shell/PageSection'
import StudentNameLink from '@/components/student/profile/StudentNameLink'
import EmptyState from '@/components/ui/EmptyState'
import { useFilterParams } from '@/hooks/useFilterParams'
import { kindWords, timeWords } from '@/lib/absenceReports'
import { dayKey, isDayKey } from '@/lib/attendanceRoll'
import { getGradeLabel, type GradeValue } from '@/lib/schoolUtils'
import { entryWords, expectedOf, signInsByStudent } from '@/lib/signIns'
import { deleteSignIn, getAbsenceReports, getAbsenceSettings, getAttendanceReasons, getSignIns } from '@/services/attendanceService'
import type { AbsenceReport, AttendanceReason, SignIn } from '@/services/types/attendance'
import { useNotificationStore } from '@/store/useNotificationStore'

const iconButton =
  'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-fill hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:h-9 lg:w-9'

const NONE: SignIn[] = []
/** How often an open page asks again: two people may be at the desk. */
const REFRESH_MS = 60_000

const Who = ({ studentId, name, grade }: { studentId: string; name: string; grade: string | null }) => (
  <>
    <span className="font-medium text-slate-900"><StudentNameLink studentId={studentId}>{name}</StudentNameLink></span>
    {grade !== null && <span className="text-slate-500"> · Grade {getGradeLabel(grade as GradeValue)}</span>}
  </>
)

interface Day {
  key: string
  entries: SignIn[] | null
  /** What families reported; null when it couldn't be read. */
  reports: AbsenceReport[] | null
}

function ArrivalsContent() {
  const { get, setParams } = useFilterParams()
  const notify = useNotificationStore((s) => s.showNotification)
  const today = dayKey(new Date())
  const date = isDayKey(get('date')) ? get('date') : today
  const ahead = date > today

  const [day, setDay] = useState<Day | null>(null)
  const [round, setRound] = useState(0)
  const reload = useCallback(() => setRound((n) => n + 1), [])
  useEffect(() => {
    let cancelled = false
    Promise.all([getSignIns(date).catch(() => null), getAbsenceReports(date).catch(() => null)]).then(([entries, reports]) => {
      if (cancelled) return
      // A refresh that failed leaves what is on screen.
      setDay((d) => (d?.key === date ? { key: date, entries: entries ?? d.entries, reports: reports ?? d.reports } : { key: date, entries, reports }))
    })
    return () => {
      cancelled = true
    }
  }, [date, round])
  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && reload()
    const timer = setInterval(again, REFRESH_MS)
    document.addEventListener('visibilitychange', again)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', again)
    }
  }, [reload])

  const [reasons, setReasons] = useState<AttendanceReason[]>([])
  const [tellsLate, setTellsLate] = useState(false)
  useEffect(() => {
    getAttendanceReasons().then(setReasons, () => {})
    getAbsenceSettings().then((s) => setTellsLate(s.notifyLate), () => {})
  }, [])

  const loaded = day?.key === date ? day : null
  const entries = loaded?.entries ?? NONE
  const entriesOf = useMemo(() => signInsByStudent(entries), [entries])
  const expected = useMemo(() => expectedOf(loaded?.reports ?? [], entries), [loaded, entries])
  const [search, setSearch] = useState('')
  const needle = search.trim().toLowerCase()
  const shown = useMemo(
    () =>
      // Newest first: what just happened at the door is on top.
      Object.values(entriesOf)
        .flatMap((theirs) => {
          const words = entryWords(theirs)
          return theirs.map((entry, i) => ({ entry, word: words[i], last: i === theirs.length - 1 }))
        })
        .filter(({ entry }) => entry.studentName.toLowerCase().includes(needle))
        .sort((a, b) => b.entry.time.localeCompare(a.entry.time) || b.entry.createdAt.localeCompare(a.entry.createdAt)),
    [entriesOf, needle],
  )

  const [start, setStart] = useState<SignInStart | null>(null)
  const [exporting, setExporting] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const remove = (entry: SignIn, word: string) =>
    setConfirm({
      title: 'Remove this entry?',
      message: <><strong>{entry.studentName}</strong>: {word.toLowerCase()} at {timeWords(entry.time)}</>,
      consequences: ['A mark on General Attendance stays as it is.'],
      confirmLabel: 'Remove entry',
      onConfirm: async () => {
        try {
          await deleteSignIn(entry.entryId)
          notify('The entry was removed.', 'success')
        } catch (e) {
          notify(e instanceof Error ? e.message : 'That didn’t work. Please try again.', 'error')
        }
        reload()
      },
    })

  return (
    <>
      <PageHeader
        title="Arrivals and pickups"
        actions={(
          <>
            <button type="button" onClick={() => setExporting(true)} className={headerButton}>
              <ArrowDownTrayIcon className="h-4 w-4" aria-hidden /> Export CSV
            </button>
            <DayStepper label="Day" date={date} today={today} onChange={(next) => isDayKey(next) && setParams({ date: next !== today ? next : null })} />
          </>
        )}
        primary={!ahead && (
          <>
            <button type="button" onClick={() => setStart({ direction: 'in' })} className={headerButton}>Sign in</button>
            <button type="button" onClick={() => setStart({ direction: 'out' })} className={headerPrimary}>Sign out</button>
          </>
        )}
      />
      <div className={PAGE_BODY}>
        <p className={PAGE_LEAD}>Sign in a student who arrives late or comes back, and sign out one who leaves during the day. Attendance sheets show it under the student&apos;s name.</p>

        {loaded && loaded.reports === null && (
          <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900" role="status">
            What families reported for this day couldn&apos;t be loaded.
            <button type="button" onClick={reload} className="cursor-pointer rounded font-medium underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">Try again</button>
          </p>
        )}

        {expected.length > 0 && (
          <PageSection title={date < today ? 'Reported, not signed in or out' : ahead ? 'Expected' : 'Expected today'} meta={String(expected.length)} className="mb-8">
            <ul className="border-t border-line">
              {expected.map(({ report: r, direction }) => (
                <li key={r.reportId} className="flex items-center gap-4 border-b border-line py-2.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block"><Who studentId={r.studentId} name={r.studentName} grade={r.grade} /></span>
                    <span className="block break-words text-slate-700">{kindWords(r)}{r.reason && `, ${r.reason}`}</span>
                    {r.note && <span className="block break-words text-slate-600">“{r.note}”</span>}
                  </span>
                  {!ahead && (
                    <button
                      type="button"
                      aria-label={`Sign ${r.studentName} ${direction}`}
                      onClick={() => setStart({ direction, student: { studentId: r.studentId, name: r.studentName }, reasonId: r.reasonId })}
                      className={headerButton}
                    >
                      Sign {direction}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </PageSection>
        )}

        <PageSection title="Log" meta={entries.length > 0 ? String(entries.length) : undefined}>
          {entries.length > 8 && <SearchField label="Find a student" value={search} onChange={setSearch} className="mb-3 w-full sm:w-56" />}
          {!loaded ? (
            <div className="flex justify-center py-16"><Spinner size="lg" /></div>
          ) : loaded.entries === null ? (
            <EmptyState
              icon={ExclamationTriangleIcon}
              iconClassName="text-rose-400"
              title="The log couldn't be loaded"
              description="Check your connection and try again."
              action={<button type="button" onClick={reload} className={headerButton}>Try again</button>}
            />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={ClockIcon}
              title={needle ? 'No student matches' : ahead ? 'This day hasn’t come yet' : 'Nobody signed in or out'}
              description={needle ? 'Try another name.' : ahead ? 'What families reported for it shows above.' : 'Late arrivals and early pickups show here once they are written down.'}
            />
          ) : (
            <ul className="border-t border-line">
              {shown.map(({ entry: e, word, last }) => (
                <li key={e.entryId} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 border-b border-line py-2.5 text-sm md:grid-cols-[11rem_minmax(0,1fr)_auto] md:items-center">
                  <span className="col-start-1 tabular-nums text-slate-900 max-md:row-start-2 md:row-start-1">
                    {word} at {timeWords(e.time)}
                  </span>
                  <span className="col-start-1 min-w-0 md:col-start-2 md:row-start-1">
                    <span className="block"><Who studentId={e.studentId} name={e.studentName} grade={e.grade} /></span>
                  </span>
                  <span className="col-start-1 min-w-0 md:col-start-2">
                    {(e.collectedBy || e.reason) && (
                      <span className="block break-words text-slate-700">{[e.collectedBy && `Collected by ${e.collectedBy}`, e.reason].filter(Boolean).join(' · ')}</span>
                    )}
                    {e.note && <span className="block break-words text-slate-600">“{e.note}”</span>}
                    <span className="block text-slate-500">Written down by {e.by ?? 'the office'}</span>
                  </span>
                  <span className="col-start-2 row-span-3 row-start-1 flex items-center md:col-start-3 md:row-span-2">
                    {last && e.direction === 'out' && date === today && (
                      <button
                        type="button"
                        aria-label={`Sign ${e.studentName} back in`}
                        onClick={() => setStart({ direction: 'in', student: { studentId: e.studentId, name: e.studentName } })}
                        className="h-10 cursor-pointer whitespace-nowrap rounded-lg px-2 text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:h-9"
                      >
                        Back in
                      </button>
                    )}
                    <button type="button" title="Change" aria-label={`Change ${e.studentName}'s entry at ${timeWords(e.time)}`} onClick={() => setStart({ entry: e })} className={iconButton}>
                      <PencilSquareIcon className="h-4 w-4" aria-hidden />
                    </button>
                    <button type="button" title="Remove" aria-label={`Remove ${e.studentName}'s entry at ${timeWords(e.time)}`} onClick={() => remove(e, word)} className={iconButton}>
                      <TrashIcon className="h-4 w-4" aria-hidden />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PageSection>
      </div>

      <SignInModal start={start} day={date} today={today} reasons={reasons} entriesOf={entriesOf} tellsLate={tellsLate} onClose={() => setStart(null)} onDone={reload} />
      <ExportSignInsModal open={exporting} today={today} onClose={() => setExporting(false)} />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}

export default function ArrivalsPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <Suspense fallback={null}>
          <ArrivalsContent />
        </Suspense>
      </main>
    </>
  )
}
