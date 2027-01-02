'use client'

// Absences → Reported by families: who will be away, late or leaving early over
// a range of days (today and the next weeks to start with), as families told
// the school or the office wrote down.

import { useEffect, useMemo, useState } from 'react'
import { CalendarDaysIcon, ExclamationTriangleIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import SearchField from '@/components/shared/SearchField'
import Spinner from '@/components/Spinner'
import StudentNameLink from '@/components/student/profile/StudentNameLink'
import { headerButton } from '@/components/shell/PageHeader'
import EmptyState from '@/components/ui/EmptyState'
import { daysWords, kindWords } from '@/lib/absenceReports'
import { excusedLabel } from '@/lib/attendanceReasons'
import { isDayKey, shiftDay } from '@/lib/attendanceRoll'
import { getGradeLabel, type GradeValue } from '@/lib/schoolUtils'
import { deleteAbsenceReport, getAbsenceReports } from '@/services/attendanceService'
import type { AbsenceReport, AttendanceReason } from '@/services/types/attendance'
import { useNotificationStore } from '@/store/useNotificationStore'
import StaffReportModal from './StaffReportModal'

const dateInput =
  'h-10 min-w-0 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-accent lg:h-9'
const iconButton =
  'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-fill hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:h-9 lg:w-9'

interface ReportedByFamiliesProps {
  today: string
  /** The days as the address has them; '' for the usual ones. */
  from: string
  to: string
  onDays: (patch: { from?: string; to?: string }) => void
  reasons: readonly AttendanceReason[]
  /** The page's "Add report" was pressed. */
  adding: boolean
  onAdded: () => void
}

export default function ReportedByFamilies({ today, from: askedFrom, to: askedTo, onDays, reasons, adding, onAdded }: ReportedByFamiliesProps) {
  const notify = useNotificationStore((s) => s.showNotification)
  const from = isDayKey(askedFrom) ? askedFrom : today
  const usualEnd = shiftDay(from, 30)
  const to = isDayKey(askedTo) && askedTo >= from ? askedTo : usualEnd
  const [round, setRound] = useState(0)
  const key = `${from}|${to}|${round}`
  const [answer, setAnswer] = useState<{ key: string; reports: AbsenceReport[] | null } | null>(null)
  useEffect(() => {
    let cancelled = false
    getAbsenceReports(from, to).then(
      (reports) => !cancelled && setAnswer({ key, reports }),
      () => !cancelled && setAnswer({ key, reports: null }),
    )
    return () => {
      cancelled = true
    }
  }, [from, to, key])
  const loading = answer?.key !== key
  const reports = answer?.reports ?? null
  const reload = () => setRound((n) => n + 1)

  const [search, setSearch] = useState('')
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (reports ?? []).filter((r) => r.studentName.toLowerCase().includes(needle))
  }, [reports, search])

  const [editing, setEditing] = useState<AbsenceReport | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const remove = (r: AbsenceReport) =>
    setConfirm({
      title: 'Remove this report?',
      message: <><strong>{r.studentName}</strong>: {kindWords(r)}, {daysWords(r.from, r.to)}.</>,
      consequences: ['Attendance already saved stays as it is.', 'Parents no longer see it in their portal.'],
      confirmLabel: 'Remove report',
      onConfirm: async () => {
        try {
          await deleteAbsenceReport(r.reportId)
          notify('The report was removed.', 'success')
        } catch (e) {
          notify(e instanceof Error ? e.message : 'That didn’t work. Please try again.', 'error')
        }
        reload()
      },
    })

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-slate-500 sm:flex-none">
          From
          <input type="date" value={from} onChange={(e) => isDayKey(e.target.value) && onDays({ from: e.target.value })} className={dateInput} />
        </label>
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-slate-500 sm:flex-none">
          To
          <input type="date" value={to} min={from} onChange={(e) => isDayKey(e.target.value) && onDays({ to: e.target.value })} className={dateInput} />
        </label>
        <SearchField label="Find a student" value={search} onChange={setSearch} className="w-full sm:w-56" />
      </div>

      {!reports && loading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : !reports ? (
        <EmptyState
          icon={ExclamationTriangleIcon}
          iconClassName="text-rose-400"
          title="The reports couldn't be loaded"
          description="Check your connection and try again."
          action={<button type="button" onClick={reload} className={headerButton}>Try again</button>}
        />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={CalendarDaysIcon}
          title={search.trim() ? 'No student matches' : 'Nothing reported'}
          description={search.trim() ? 'Try another name or other days.' : 'No family has said that a child is away, late or leaving early on these days.'}
        />
      ) : (
        <ul className={`border-t border-line transition-opacity ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          {shown.map((r) => (
            <li key={r.reportId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 border-b border-line py-2.5 text-sm md:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1.6fr)_auto] md:items-center">
              <span className="col-start-1 row-start-2 text-slate-600 md:row-start-1 md:text-slate-900">{daysWords(r.from, r.to)}</span>
              <span className="col-start-1 row-start-1 min-w-0 md:col-start-2">
                <span className="font-medium text-slate-900"><StudentNameLink studentId={r.studentId}>{r.studentName}</StudentNameLink></span>
                {r.grade !== null && <span className="text-slate-500"> · Grade {getGradeLabel(r.grade as GradeValue)}</span>}
              </span>
              <span className="col-start-1 row-start-3 min-w-0 md:col-start-3 md:row-start-1">
                <span className="block break-words text-slate-900">
                  {kindWords(r)}{r.reason && `, ${r.reason}`}{r.excused !== null && <span className="text-slate-500"> · {excusedLabel(r.excused)}</span>}
                </span>
                {r.note && <span className="block break-words text-slate-600">“{r.note}”</span>}
                <span className="block text-slate-500">{r.byStaff ? `Written down by ${r.by ?? 'the office'}` : `From ${r.by ?? 'a guardian'}`}</span>
              </span>
              <span className="col-start-2 row-span-3 row-start-1 flex md:col-start-4 md:row-span-1">
                <button type="button" title="Change" aria-label={`Change ${r.studentName}'s report`} onClick={() => setEditing(r)} className={iconButton}>
                  <PencilSquareIcon className="h-4 w-4" aria-hidden />
                </button>
                <button type="button" title="Remove" aria-label={`Remove ${r.studentName}'s report`} onClick={() => remove(r)} className={iconButton}>
                  <TrashIcon className="h-4 w-4" aria-hidden />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <StaffReportModal
        open={adding ? 'new' : editing}
        today={today}
        reasons={reasons}
        onClose={() => {
          setEditing(null)
          if (adding) onAdded()
        }}
        onDone={reload}
      />
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}
