'use client'

import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  ClipboardDocumentCheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '@heroicons/react/24/outline'
import { ChildLite, useSelectedChildStore, useVisibleChildren } from '@/store/useSelectedChildStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { getChildAttendance } from '@/services/parentPortalService'
import { ChildAttendance } from '@/services/types/parentPortal'
import ParentPageShell from '@/components/parent/ParentPageShell'
import { headerPrimaryParent } from '@/components/shell/PageHeader'
import FamilyReportList from '@/components/attendance/reports/FamilyReportList'
import FamilyReportModal, { type ReportStart } from '@/components/attendance/reports/FamilyReportModal'
import ChildSections from '@/components/parent/ChildSections'
import ChildJumpNav from '@/components/parent/ChildJumpNav'
import ParentFilterBar from '@/components/parent/ParentFilterBar'
import ParentEmptyState from '@/components/parent/ParentEmptyState'
import AttendanceMonthGrid from '@/components/parent/AttendanceMonthGrid'
import TermPicker from '@/components/parent/TermPicker'
import Spinner from '@/components/Spinner'
import { EXPLAIN_DAYS, kindWords, toldAbout } from '@/lib/absenceReports'
import { ATTENDANCE_STATUS_LABEL, shiftDay } from '@/lib/attendanceRoll'
import { reasonLine } from '@/lib/attendanceReasons'
import { notableDays, signInLine, wantsReason } from '@/lib/signIns'
import { useFamilyReports } from '@/hooks/useFamilyReports'
import type { FamilyReports } from '@/services/types/attendance'
import { useFilterParams } from '@/hooks/useFilterParams'
import CourseAttendanceList from '@/components/highSchool/family/CourseAttendanceList'

type Month = { year: number; month: number } // month 1-12

const monthOf = (iso: string): Month => ({
  year: parseInt(iso.slice(0, 4), 10),
  month: parseInt(iso.slice(5, 7), 10),
})
const monthKey = (m: Month) => m.year * 12 + (m.month - 1)
const addMonths = (m: Month, delta: number): Month => {
  const k = monthKey(m) + delta
  return { year: Math.floor(k / 12), month: (k % 12) + 1 }
}
const monthLabel = (m: Month) =>
  new Date(Date.UTC(m.year, m.month - 1, 1)).toLocaleDateString('en-CA', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

const StatTile: React.FC<{ label: string; value: string; accent?: string }> = ({
  label,
  value,
  accent = 'text-slate-900',
}) => (
  <div className="bg-white rounded-2xl shadow-sm border border-stone-200/70 p-4">
    <p className="text-xs font-medium text-slate-500 mb-1">{label}</p>
    <p className={`text-2xl font-bold ${accent}`}>{value}</p>
  </div>
)

interface ChildAttendanceSectionProps {
  child: ChildLite
  termId: string
  /** What the school takes reports with; null where it doesn't. */
  reporting: FamilyReports | null
  onReport: (studentId: string, day: string) => void
}

const ChildAttendanceSection: React.FC<ChildAttendanceSectionProps> = ({ child, termId, reporting, onReport }) => {
  const [attendance, setAttendance] = useState<ChildAttendance | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [viewMonth, setViewMonth] = useState<Month | null>(null)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId) // refetch when the selected school year changes
  // Loading is derived: the attendance on screen belongs to `loadedFor`, so
  // any other child/term/year combination is still in flight.
  const fetchKey = `${child.studentId}|${termId}|${selectedYearId ?? ''}`
  const [loadedFor, setLoadedFor] = useState<string | null>(null)
  const loading = loadedFor !== fetchKey

  useEffect(() => {
    // One fetch for the whole term; month paging slices client-side.
    getChildAttendance(child.studentId, termId ? { termId } : undefined)
      .then((res) => {
        const data = res.data || null
        setAttendance(data)
        setError(null)
        if (data) {
          const today = new Date().toISOString().slice(0, 10)
          const from = data.from ? String(data.from).slice(0, 10) : today
          const to = data.to ? String(data.to).slice(0, 10) : today
          // Start on the current month, clamped into the term window.
          const clamped = today < from ? from : today > to ? to : today
          setViewMonth(monthOf(clamped))
        }
      })
      .catch((err) => {
        console.error(err)
        setError('Failed to load attendance.')
      })
      .finally(() => setLoadedFor(fetchKey))
  }, [child.studentId, termId, selectedYearId, fetchKey])

  const range = useMemo(() => {
    if (!attendance?.from || !attendance?.to) return null
    return {
      first: monthOf(String(attendance.from).slice(0, 10)),
      last: monthOf(String(attendance.to).slice(0, 10)),
    }
  }, [attendance])

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner size="md" />
      </div>
    )
  }
  if (error) {
    return (
      <ParentEmptyState
        icon={ClipboardDocumentCheckIcon}
        title="Something went wrong"
        message={error}
      />
    )
  }
  const byCourse = attendance?.byCourse?.some((c) => c.total > 0) ? <CourseAttendanceList courses={attendance.byCourse} /> : null
  // Away, late, or signed in or out during the day.
  const missed = attendance ? notableDays(attendance) : []
  /** What was told to the school about a day that has no reason yet, or whether it can still be. */
  const explaining = (day: string) => {
    if (!reporting) return null
    const told = toldAbout(reporting.reports, child.studentId, day)
    if (told) return <span className="block text-slate-500">{told.mine ? 'You told the school' : 'Told to the school'}: {told.reason ?? kindWords(told)}</span>
    if (day < shiftDay(reporting.today, -EXPLAIN_DAYS)) return null
    return (
      <button type="button" onClick={() => onReport(child.studentId, day)} className="cursor-pointer rounded font-medium text-amber-800 hover:text-amber-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
        Tell the school why
      </button>
    )
  }
  const notable = missed.length > 0 ? (
    <div>
      <h4 className="mb-3 text-base font-semibold text-slate-900">{missed.some((d) => d.times?.length) ? 'Absences, arrivals and pickups' : 'Absences and late arrivals'}</h4>
      <ul className="max-h-96 divide-y divide-stone-100 overflow-y-auto rounded-2xl border border-stone-200/70 bg-white shadow-sm">
        {missed.map((d) => (
          <li key={d.date} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
            <span className="min-w-0">
              <span className="block font-medium text-slate-900">
                {new Date(`${d.date}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}
              </span>
              {d.times && <span className="block text-slate-700">{signInLine(d.times)}</span>}
              {wantsReason(d) && <span className="block text-slate-500">{reasonLine(d.reason, d.excused)}</span>}
              {wantsReason(d) && !d.reason && explaining(d.date)}
            </span>
            {d.status && (
              <span
                className={`flex-shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                  d.status === 'ABSENT' ? 'bg-rose-100 text-rose-800' : d.status === 'LATE' ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                }`}
              >
                {ATTENDANCE_STATUS_LABEL[d.status]}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  ) : null
  if (!attendance || attendance.summary.totalDays === 0) {
    // A high school may take attendance only in its classes, and the office may sign a child out before anybody is marked.
    if (notable || byCourse) return <div className="space-y-4">{notable}{byCourse}</div>
    return (
      <ParentEmptyState
        icon={ClipboardDocumentCheckIcon}
        title="No attendance yet"
        message="No attendance has been recorded for this term yet."
      />
    )
  }

  const { summary } = attendance
  const canPrev = range && viewMonth ? monthKey(viewMonth) > monthKey(range.first) : false
  const canNext = range && viewMonth ? monthKey(viewMonth) < monthKey(range.last) : false

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatTile label="Present" value={String(summary.presentDays)} accent="text-emerald-600" />
        <StatTile label="Late" value={String(summary.lateDays)} accent="text-amber-600" />
        <StatTile label="Absent" value={String(summary.absentDays)} accent="text-rose-600" />
        <StatTile
          label="Attendance Rate"
          value={summary.pct != null ? `${summary.pct}%` : '—'}
        />
      </div>

      {viewMonth && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-base font-semibold text-slate-900">{monthLabel(viewMonth)}</h4>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setViewMonth(addMonths(viewMonth, -1))}
                disabled={!canPrev}
                className="p-2 rounded-lg text-slate-500 hover:bg-stone-100 disabled:opacity-30 disabled:cursor-default cursor-pointer transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeftIcon className="w-5 h-5" />
              </button>
              <button
                onClick={() => setViewMonth(addMonths(viewMonth, 1))}
                disabled={!canNext}
                className="p-2 rounded-lg text-slate-500 hover:bg-stone-100 disabled:opacity-30 disabled:cursor-default cursor-pointer transition-colors"
                aria-label="Next month"
              >
                <ChevronRightIcon className="w-5 h-5" />
              </button>
            </div>
          </div>
          <AttendanceMonthGrid
            year={viewMonth.year}
            month={viewMonth.month}
            days={attendance.days}
          />
        </div>
      )}

      {notable}

      {byCourse}
    </div>
  )
}

type Reporting = ReturnType<typeof useFamilyReports> & { start: ReportStart | null; setStart: (start: ReportStart | null) => void }

const ParentAttendanceContent: React.FC<Reporting> = ({ info, reload, start, setStart }) => {
  // The term lives in the URL (?termId=) so Back, refresh and the sidebar's
  // filter memory all restore it.
  const { get, setParams } = useFilterParams({ transient: ['report', 'day'] })
  const termId = get('termId')
  const visibleChildren = useVisibleChildren()
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)

  // A term from one year is meaningless in another — snap back to the
  // year's default term whenever the selected school year changes (not on
  // the first render, where the URL may already carry this year's term).
  const seenYearRef = useRef(selectedYearId)
  useEffect(() => {
    if (seenYearRef.current === selectedYearId) return
    seenYearRef.current = selectedYearId
    setParams({ termId: null })
  }, [selectedYearId, setParams])

  // The email's "Tell the school why" (?report=<child>&day=): opens the dialog
  // on that child and day, unless it was told already, and then lets go of the
  // address so a refresh doesn't open it again.
  const family = useSelectedChildStore((s) => s.children)
  const [asked, askedDay] = [get('report'), get('day')]
  useEffect(() => {
    if (!asked || !info || family.length === 0) return
    const day = /^\d{4}-\d{2}-\d{2}$/.test(askedDay) ? askedDay : info.today
    if (!toldAbout(info.reports, asked, day) && family.some((c) => c.studentId === asked)) setStart({ studentId: asked, day })
    setParams({ report: null, day: null })
  }, [asked, askedDay, info, family, setParams, setStart])
  const visibleIds = new Set(visibleChildren.map((c) => c.studentId))

  return (
    <>
      {info && <FamilyReportModal start={start} info={info} family={family} onClose={() => setStart(null)} onDone={reload} />}
      <ParentFilterBar>
        {/* Attendance is a per-term day grid — no "all terms" view */}
        <TermPicker
          value={termId}
          onChange={(next) => setParams({ termId: next || null })}
          includeAll={false}
          grades={visibleChildren.map((c) => c.grade)}
        />
      </ParentFilterBar>

      {info && (
        <FamilyReportList
          reports={info.reports.filter((r) => visibleIds.has(r.studentId))}
          named={family.length > 1}
          today={info.today}
          onEdit={(report) => setStart({ report })}
          onChanged={reload}
        />
      )}

      <ChildSections
        renderChild={(child) => (
          <ChildAttendanceSection child={child} termId={termId} reporting={info} onReport={(studentId, day) => setStart({ studentId, day })} />
        )}
      />
      <ChildJumpNav />
    </>
  )
}

const ParentAttendancePage: React.FC = () => {
  const reports = useFamilyReports()
  const visible = useVisibleChildren()
  const [start, setStart] = useState<ReportStart | null>(null)
  return (
    <ParentPageShell
      title="Attendance"
      primary={reports.info && visible.length > 0 && (
        <button type="button" onClick={() => setStart({ studentId: visible.length === 1 ? visible[0].studentId : undefined })} className={headerPrimaryParent}>
          Report an absence
        </button>
      )}
    >
      <Suspense fallback={<div className="h-[520px] rounded-2xl border border-stone-200/70 bg-white" />}>
        <ParentAttendanceContent {...reports} start={start} setStart={setStart} />
      </Suspense>
    </ParentPageShell>
  )
}

export default ParentAttendancePage
