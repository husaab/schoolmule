'use client'

// Absences: every absence and late of the school's daily attendance over a
// range of days, with why, and an export of the same list. The filters live
// in the URL. A row's date opens that day's roll on that student, where the
// mark, reason and note are changed. A row without a reason shows the family's,
// when they gave one, to use as it is.
//
// The second view (?view=reported) is what families told the school.

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowDownTrayIcon, CalendarDaysIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, PlusIcon } from '@heroicons/react/24/outline'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import Spinner from '@/components/Spinner'
import ReportedByFamilies from '@/components/attendance/reports/ReportedByFamilies'
import Segmented from '@/components/shared/Segmented'
import StudentNameLink from '@/components/student/profile/StudentNameLink'
import EmptyState from '@/components/ui/EmptyState'
import SearchableSelect from '@/components/ui/SearchableSelect'
import StatTile from '@/components/ui/StatTile'
import { useDebouncedParam, useFilterParams } from '@/hooks/useFilterParams'
import { NO_REASON, excusedLabel } from '@/lib/attendanceReasons'
import { ATTENDANCE_STATUS_LABEL, dayFromKey, dayKey, isDayKey, shiftDay } from '@/lib/attendanceRoll'
import { canOpenPath } from '@/lib/permissions'
import { getGradeLabel, type GradeValue } from '@/lib/schoolUtils'
import { useSchoolGrades } from '@/hooks/useSchoolGrades'
import { downloadAbsences, getAbsences, getAttendanceReasons, submitGeneralAttendance } from '@/services/attendanceService'
import type { AbsenceFilters, AbsenceList, AbsenceRow, AttendanceReason } from '@/services/types/attendance'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import PageHeader, { PAGE_BODY, PAGE_LEAD, headerButton, headerPrimary } from '@/components/shell/PageHeader'

const button =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'
const dateInput =
  'h-10 w-full min-w-0 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-cyan-500'

const shortDay = (key: string) => dayFromKey(key)?.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) ?? key

const StatusPill = ({ status }: { status: AbsenceRow['status'] }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${status === 'ABSENT' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'}`}>
    {ATTENDANCE_STATUS_LABEL[status]}
  </span>
)

function Reason({ row, busy, onUse }: { row: AbsenceRow; busy: boolean; onUse: (row: AbsenceRow) => void }) {
  if (!row.reason) {
    const said = row.reported
    if (!said) return <span className="text-slate-500">{NO_REASON}</span>
    return (
      <span className="block text-slate-700">
        <span className="break-words">Family reported: {said.reason ?? 'no reason'}{said.note && `. “${said.note}”`}</span>
        {said.reasonId && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onUse(row)}
            aria-label={`Use the family's reason for ${row.name} on ${shortDay(row.date)}`}
            className="block cursor-pointer rounded font-medium text-cyan-700 hover:text-cyan-800 disabled:cursor-wait disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            Use this reason
          </button>
        )}
      </span>
    )
  }
  return (
    <span className="text-slate-900">
      {row.reason}
      {row.excused !== null && <span className="text-slate-500"> · {excusedLabel(row.excused)}</span>}
    </span>
  )
}

function AbsencesContent() {
  const filters = useFilterParams({ transient: ['page'] })
  const { get, setParams } = filters
  const notify = useNotificationStore((s) => s.showNotification)
  const user = useUserStore((s) => s.user)
  const canSetUp = canOpenPath('/admin-panel/attendance-reasons', user)
  const reportedView = get('view') === 'reported'
  const [adding, setAdding] = useState(false)
  const gradeOptions = useSchoolGrades().options

  const today = dayKey(new Date())
  const to = isDayKey(get('to')) ? get('to') : today
  const from = isDayKey(get('from')) ? get('from') : shiftDay(to, -30)
  const [search, setSearch] = useDebouncedParam(filters, 'q')
  const [status, reasonId, excused, grade, q] = [get('status'), get('reason'), get('excused'), get('grade'), get('q')]
  const page = Math.max(1, Number(get('page')) || 1)
  const query = useMemo<AbsenceFilters>(() => ({ from, to, status, reasonId, excused, grade, q }), [from, to, status, reasonId, excused, grade, q])
  const set = (patch: Record<string, string | null>) => setParams({ ...patch, page: null })
  const narrowed = Boolean(status || reasonId || excused || grade || q)
  const clear = () => set({ status: null, reason: null, excused: null, grade: null, q: null })

  const [reasons, setReasons] = useState<AttendanceReason[]>([])
  useEffect(() => {
    getAttendanceReasons().then(setReasons, () => {})
  }, [])

  // The list on screen belongs to the query it was asked with; a late answer to an older one is dropped.
  const [answer, setAnswer] = useState<{ key: string; list: AbsenceList | null; error: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify([query, page, attempt])
  useEffect(() => {
    let cancelled = false
    getAbsences(query, page).then(
      (list) => !cancelled && setAnswer({ key, list, error: '' }),
      (e) => !cancelled && setAnswer({ key, list: null, error: e instanceof Error ? e.message : 'The absences could not be loaded.' }),
    )
    return () => {
      cancelled = true
    }
  }, [query, page, key])
  const loading = answer?.key !== key
  const list = answer?.list ?? null
  const pages = list ? Math.max(1, Math.ceil(list.pagination.total / list.pagination.limit)) : 1

  // The family's reason goes onto the saved mark as it is; the staff note stays.
  const [using, setUsing] = useState<string | null>(null)
  const applyReason = async (row: AbsenceRow) => {
    if (!user.school || !row.reported?.reasonId) return
    setUsing(`${row.studentId}:${row.date}`)
    try {
      await submitGeneralAttendance({ attendanceDate: row.date, entries: [{ studentId: row.studentId, status: row.status, reasonId: row.reported.reasonId }], school: user.school })
      notify(`${row.name}: ${row.reported.reason}.`, 'success')
      setAttempt((n) => n + 1)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That didn’t work. Please try again.', 'error')
    } finally {
      setUsing(null)
    }
  }

  const [exporting, setExporting] = useState(false)
  const exportCsv = async () => {
    setExporting(true)
    try {
      await downloadAbsences(query)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'The absences could not be exported.', 'error')
    } finally {
      setExporting(false)
    }
  }

  const count = (n: number | undefined) => n ?? '–'
  return (
    <>
    <PageHeader
      title="Absences"
      actions={(
        <>
          {canSetUp && <Link href="/admin-panel/attendance-reasons" className={headerButton}>Settings</Link>}
          {!reportedView && <button type="button" onClick={exportCsv} disabled={exporting || loading || !list?.pagination.total} className={headerButton}>
            <ArrowDownTrayIcon className="h-4 w-4" aria-hidden />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>}
        </>
      )}
      primary={reportedView && (
        <button type="button" onClick={() => setAdding(true)} className={headerPrimary}>
          <PlusIcon className="h-4 w-4" aria-hidden /> Add report
        </button>
      )}
    />
    <div className={PAGE_BODY}>
      <Segmented
        label="What to show"
        options={[{ id: 'marked', label: 'Marked' }, { id: 'reported', label: 'Reported by families' }]}
        value={reportedView ? 'reported' : 'marked'}
        // The two look at different days: one back, the other ahead.
        onChange={(id) => setParams({ view: id === 'reported' ? id : null, from: null, to: null, page: null })}
        className="mb-5"
      />
      {reportedView ? (
        <ReportedByFamilies today={today} from={get('from')} to={get('to')} onDays={(days) => setParams(days)} reasons={reasons} adding={adding} onAdded={() => setAdding(false)} />
      ) : (
      <>
      <p className={PAGE_LEAD}>Absences and lates from General Attendance, with the reason and staff note.</p>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile dense label="Absent" value={count(list?.summary.absent)} loading={!list && loading} />
        <StatTile dense label="Late" value={count(list?.summary.late)} loading={!list && loading} />
        <StatTile dense label="Excused" value={count(list?.summary.excused)} loading={!list && loading} />
        <StatTile dense label="Unexcused" value={count(list?.summary.unexcused)} loading={!list && loading} />
        <StatTile dense label={NO_REASON} value={count(list?.summary.noReason)} loading={!list && loading} />
      </div>

      <div className="rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div className="grid grid-cols-2 gap-3 border-b border-slate-100 p-4 sm:p-6 lg:grid-cols-4">
          <label className="text-xs font-medium text-slate-500">
            From
            <input type="date" value={from} max={to} onChange={(e) => isDayKey(e.target.value) && set({ from: e.target.value })} className={`${dateInput} mt-1`} />
          </label>
          <label className="text-xs font-medium text-slate-500">
            To
            <input type="date" value={to} min={from} onChange={(e) => isDayKey(e.target.value) && set({ to: e.target.value })} className={`${dateInput} mt-1`} />
          </label>
          <div className="relative col-span-2 self-end">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              type="search"
              aria-label="Search students"
              placeholder="Search by name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${dateInput} cursor-text pl-9`}
            />
          </div>
          <SearchableSelect
            value={status}
            onChange={(v) => set({ status: v })}
            allLabel="Absent and late"
            ariaLabel="Filter by mark"
            options={[
              { value: 'ABSENT', label: 'Absent' },
              { value: 'LATE', label: 'Late' },
            ]}
          />
          <SearchableSelect
            value={reasonId}
            onChange={(v) => set({ reason: v })}
            allLabel="All reasons"
            ariaLabel="Filter by reason"
            options={reasons.map((r) => ({ value: r.reasonId, label: r.retired ? `${r.label} (retired)` : r.label }))}
          />
          <SearchableSelect
            value={excused}
            onChange={(v) => set({ excused: v })}
            allLabel="Excused or not"
            ariaLabel="Filter by excused or unexcused"
            options={[
              { value: 'excused', label: 'Excused' },
              { value: 'unexcused', label: 'Unexcused' },
              { value: 'none', label: NO_REASON },
            ]}
          />
          <SearchableSelect
            value={grade}
            onChange={(v) => set({ grade: v })}
            allLabel="All grades"
            ariaLabel="Filter by grade"
            options={gradeOptions.map((g) => ({ value: String(g.value), label: `Grade ${g.label}` }))}
          />
        </div>

        {!list && loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="lg" />
          </div>
        ) : !list ? (
          <EmptyState
            icon={ExclamationTriangleIcon}
            iconClassName="text-rose-400"
            title="The absences couldn't be loaded"
            description={answer?.error}
            action={
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className={button}>
                Try again
              </button>
            }
          />
        ) : list.data.length === 0 ? (
          <EmptyState
            icon={CalendarDaysIcon}
            title={narrowed ? 'Nothing matches' : 'No absences or lates'}
            description={narrowed ? 'Try other filters or a longer range of days.' : 'Nobody was marked absent or late on these days.'}
            action={
              narrowed ? (
                <button type="button" onClick={clear} className={button}>
                  Clear filters
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className={`transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
            <ul className="divide-y divide-slate-100">
              <li aria-hidden className="hidden px-6 py-3 text-xs font-semibold text-slate-500 md:grid md:grid-cols-[10rem_minmax(0,1fr)_5rem_minmax(0,1fr)_minmax(0,1.3fr)] md:gap-4">
                <span>Date</span>
                <span>Student</span>
                <span>Mark</span>
                <span>Reason</span>
                <span>Staff note</span>
              </li>
              {list.data.map((row) => (
                <li
                  key={`${row.studentId}:${row.date}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 py-3 text-sm sm:px-6 md:grid-cols-[10rem_minmax(0,1fr)_5rem_minmax(0,1fr)_minmax(0,1.3fr)] md:items-start"
                >
                  <span className="order-3 col-span-2 md:order-none md:col-span-1">
                    <Link
                      href={`/attendance/general?date=${row.date}&q=${encodeURIComponent(row.name)}`}
                      title="Open this day's attendance"
                      className="text-cyan-700 hover:text-cyan-800 hover:underline"
                    >
                      {shortDay(row.date)}
                    </Link>
                  </span>
                  <span className="order-1 min-w-0 md:order-none">
                    <span className="block truncate font-medium text-slate-900">
                      <StudentNameLink studentId={row.studentId}>{row.name}</StudentNameLink>
                    </span>
                    {row.grade !== null && <span className="text-slate-500">Grade {getGradeLabel(row.grade as GradeValue)}</span>}
                  </span>
                  <span className="order-2 md:order-none">
                    <StatusPill status={row.status} />
                  </span>
                  <span className="order-4 col-span-2 md:order-none md:col-span-1">
                    <Reason row={row} busy={using !== null} onUse={(r) => void applyReason(r)} />
                  </span>
                  <span className="order-5 col-span-2 break-words text-slate-600 md:order-none md:col-span-1">
                    {row.note && <span className="md:hidden">Staff note: </span>}
                    {row.note}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-500 sm:px-6">
              <span>
                {list.pagination.total} in this list
                {narrowed && (
                  <button type="button" onClick={clear} className="ml-3 cursor-pointer font-medium text-cyan-700 hover:text-cyan-800">
                    Clear filters
                  </button>
                )}
              </span>
              {pages > 1 && (
                <span className="flex items-center gap-2">
                  <button type="button" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })} className={button}>
                    Previous
                  </button>
                  Page {page} of {pages}
                  <button type="button" disabled={page >= pages} onClick={() => setParams({ page: String(page + 1) })} className={button}>
                    Next
                  </button>
                </span>
              )}
            </div>
          </div>
        )}
      </div>
      </>
      )}
    </div>
    </>
  )
}

export default function AbsencesPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="min-h-screen bg-white pb-16 pt-page-top lg:ml-sidebar">
        <Suspense fallback={null}>
          <AbsencesContent />
        </Suspense>
      </main>
    </>
  )
}
