'use client'

// Take attendance for a list of students on one day: Present, Late or Absent
// per student (picking the mark a student already has clears it), "Mark rest
// present" for a grade or everyone at once (with Undo), and Save. General Attendance and Class Attendance are this one
// component with a different roster, so they look and behave the same; the
// app's AttendanceTaker is its counterpart.
//
// The three marks are one control. Only the chosen one is coloured, so a
// glance down the list shows who is marked and how.
//
// The day, the search and (on the whole school's roll) the grade filter live
// in the URL (useFilterParams), so the page must render this under a
// <Suspense> boundary.
//
// A save on General Attendance also marks each student in their classes, so a
// class roll labels a mark that came from there ("From General Attendance")
// until the teacher changes it.
//
// An Absent or Late row offers a reason and a staff note (MarkDetails), never
// required.
//
// What a family reported for the day stands under the child's name. It marks
// nobody by itself: "Mark rest present" gives that child the reported mark
// instead of Present, and picking it fills in the family's reason.
//
// Who the office signed in or out that day stands there too ("Left at 1:15
// p.m."), so nobody looks for a child who went home.

import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ExclamationTriangleIcon, MagnifyingGlassIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import { CheckCircleIcon } from '@heroicons/react/20/solid'
import Avatar from '@/components/avatar/Avatar'
import Spinner from '@/components/Spinner'
import DayStepper from '@/components/shared/DayStepper'
import FilterChips from '@/components/shared/FilterChips'
import SearchField from '@/components/shared/SearchField'
import PageHeader, { PAGE_GUTTER, headerButton, headerPrimary } from '@/components/shell/PageHeader'
import HeaderBack from '@/components/shell/HeaderBack'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import StudentNameLink from '@/components/student/profile/StudentNameLink'
import MarkDetails, { MarkSummary } from '@/components/attendance/MarkDetails'
import EmptyState from '@/components/ui/EmptyState'
import { useDebouncedParam, useFilterParams } from '@/hooks/useFilterParams'
import { reportLine, reportedMarks, reportsByStudent } from '@/lib/absenceReports'
import {
  ATTENDANCE_STATUSES,
  ATTENDANCE_STATUS_LABEL,
  NO_DETAIL,
  applyBulk,
  attendanceChanges,
  bulkPresent,
  bulkWords,
  countChanges,
  countMarks,
  dayFromKey,
  dayKey,
  detailsFrom,
  detailsSavedElsewhere,
  fromGeneralAfterSave,
  isDayKey,
  savedFrom,
  showsGeneralMark,
  takesDetail,
  toggleMark,
  undoBulk,
  unmarkedOf,
  withReportedReasons,
  withSavedElsewhere,
  type AttendanceChanges,
  type AttendanceMarks,
  type BulkMark,
  type MarkDetail,
  type MarkDetails as Details,
  type ReportedMark,
  type SavedAttendance,
  type SavedDay,
} from '@/lib/attendanceRoll'
import { gradeChips } from '@/lib/gradeChips'
import { guardedLinkTarget } from '@/lib/leaveGuard'
import { onDataChange } from '@/lib/muley/dataChanges'
import { getGradeLabel, getGradeNumericValue, type GradeValue } from '@/lib/schoolUtils'
import { signInLine, signInsByStudent } from '@/lib/signIns'
import { getAttendanceReasons } from '@/services/attendanceService'
import type { AbsenceReport, AttendanceReason, AttendanceStatus, SignIn } from '@/services/types/attendance'
import type { AvatarSpec } from '@/services/types/profile'
import { useNotificationStore } from '@/store/useNotificationStore'

export interface RollStudent {
  studentId: string
  name: string
  grade: GradeValue | null
  avatar?: AvatarSpec | null
  photoUrl?: string | null
}

interface AttendanceRollProps {
  title: string
  subtitle?: string
  /** A link in the title row, e.g. to the Absences page. */
  extra?: React.ReactNode
  /** One line under the list: something a save also does. */
  note?: string
  /** A link back to the list this roll was opened from (class attendance). */
  back?: { to: string; label: string }
  /** The students to mark. A new function (a new class, a new school year) reloads them. */
  loadRoster: () => Promise<RollStudent[]>
  /** The marks already saved for a day. */
  loadMarks: (date: string) => Promise<SavedDay>
  /** What families reported for a day. */
  loadReports: (date: string) => Promise<AbsenceReport[]>
  /** Who the office signed in or out on a day. */
  loadSignIns: (date: string) => Promise<SignIn[]>
  /** Stores what changed. Throws when it could not be saved. */
  save: (date: string, changes: AttendanceChanges) => Promise<void>
  /** One section per grade, with the grade filter (the whole school's roll). */
  byGrade?: boolean
  /** What a change saved through Muley announces for a day (lib/muley/dataChanges): the day on screen takes in any of them. */
  changeTopics?: (date: string) => string[]
}

// ── Looks ───────────────────────────────────────────────────────────────────

const markButton =
  'h-9 flex-1 cursor-pointer rounded-md px-1.5 text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 disabled:cursor-not-allowed sm:h-8 sm:w-[4.5rem] sm:flex-none'
const markOff = 'text-slate-600 hover:bg-white/70 hover:text-slate-900 disabled:hover:bg-transparent'
/** Chosen: filled with the status colour. */
const markOn: Record<AttendanceStatus, string> = {
  PRESENT: 'bg-emerald-700 font-medium text-white shadow-sm',
  LATE: 'bg-amber-700 font-medium text-white shadow-sm',
  ABSENT: 'bg-rose-700 font-medium text-white shadow-sm',
}

const textButton = 'cursor-pointer rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50'

const Count = ({ n }: { n: number }) => <strong className="font-semibold tabular-nums text-slate-900">{n}</strong>

const longDay = (key: string): string =>
  dayFromKey(key)?.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) ?? key

const messageOf = (err: unknown, fallback: string): string => (err instanceof Error && err.message ? err.message : fallback)

// ── One student ─────────────────────────────────────────────────────────────

interface StudentRowProps {
  student: RollStudent
  status: AttendanceStatus | null
  /** The mark is the one General Attendance gave them (a class roll). */
  fromGeneral: boolean
  disabled: boolean
  showGrade: boolean
  detail: MarkDetail
  reasons: readonly AttendanceReason[]
  reports: readonly AbsenceReport[]
  /** The mark those reports stand for. */
  said: ReportedMark | undefined
  /** "Left at 1:15 p.m."; empty for a child the office didn't sign in or out. */
  seen: string
  onPick: (studentId: string, status: AttendanceStatus) => void
  onDetail: (studentId: string, patch: Partial<MarkDetail>) => void
}

const StudentRow = memo(function StudentRow({ student, status, fromGeneral, disabled, showGrade, detail, reasons, reports, said, seen, onPick, onDetail }: StudentRowProps) {
  const [editing, setEditing] = useState(false)
  const grade = showGrade && student.grade !== null ? `Grade ${getGradeLabel(student.grade)}` : null
  const detailed = takesDetail(status)
  return (
    <li className="border-b border-line">
      <div className="flex min-h-14 items-center gap-3 py-1.5">
        <Avatar student name={student.name} avatar={student.avatar} photoUrl={student.photoUrl} size={32} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 text-xs text-slate-500">
          <span className="min-w-0 max-w-full text-sm font-medium leading-5 text-slate-900">
            <StudentNameLink studentId={student.studentId}>{student.name}</StudentNameLink>
          </span>
          {grade && <span>{grade}</span>}
          {fromGeneral && <span title="Marked on General Attendance. Pick another mark to change it for this class.">From General Attendance</span>}
          {detailed && !editing && <MarkSummary name={student.name} detail={detail} reasons={reasons} disabled={disabled} onEdit={() => setEditing(true)} />}
        </div>
        <div role="group" aria-label={`Attendance for ${student.name}`} className="flex w-[11.5rem] shrink-0 rounded-lg bg-fill p-0.5 sm:w-auto">
          {ATTENDANCE_STATUSES.map((option) => {
            const on = status === option
            return (
              <button
                key={option}
                type="button"
                aria-pressed={on}
                disabled={disabled}
                onClick={() => onPick(student.studentId, option)}
                className={`${markButton} ${on ? markOn[option] : markOff}`}
              >
                {ATTENDANCE_STATUS_LABEL[option]}
              </button>
            )
          })}
        </div>
      </div>
      {(reports.length > 0 || seen) && (
        // Under the whole row: beside the name there is no room for it on a phone.
        <div className="-mt-1 pb-2 pl-11 text-xs text-slate-700">
          {seen && <p className="font-medium text-slate-900">{seen}</p>}
          {reports.map((r) => (
            <p key={r.reportId} className="break-words">
              {reportLine(r)}
              {r.note && <>. “{r.note}”</>}
            </p>
          ))}
          {said?.reasonId && said.status === status && !detail.reasonId && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onDetail(student.studentId, { reasonId: said.reasonId })}
              aria-label={`Use the family's reason for ${student.name}`}
              className="cursor-pointer rounded py-0.5 font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              Use this reason
            </button>
          )}
        </div>
      )}
      {detailed && editing && (
        <MarkDetails studentId={student.studentId} name={student.name} detail={detail} reasons={reasons} disabled={disabled} onChange={onDetail} onDone={() => setEditing(false)} />
      )}
    </li>
  )
})

// ── The roll ────────────────────────────────────────────────────────────────

/** What was loaded, and what it was loaded with: a stale answer never shows. */
interface LoadedRoster {
  loader: AttendanceRollProps['loadRoster']
  students: RollStudent[]
}
interface LoadedDay extends SavedDay {
  loader: AttendanceRollProps['loadMarks']
  date: string
  marks: AttendanceMarks
  /** The reasons and notes on screen; `details` holds the saved ones. */
  typed: Details
  /** What families reported for the day; null when it couldn't be read. */
  reports: AbsenceReport[] | null
  /** Each child's "Left at 1:15 p.m."; null when it couldn't be read. */
  seen: Record<string, string> | null
}
interface LoadFailure {
  loader: unknown
  date?: string
  attempt: number
}
type Leaving = { date: string } | { href: string }

const NO_ONE: ReadonlySet<string> = new Set()
const NO_DETAILS: Details = {}
const NO_REPORTS: AbsenceReport[] = []

const seenLines = (entries: readonly SignIn[]): Record<string, string> =>
  Object.fromEntries(Object.entries(signInsByStudent(entries)).map(([studentId, day]) => [studentId, signInLine(day)]))

export default function AttendanceRoll({ title, subtitle, extra, note, back, loadRoster, loadMarks, loadReports, loadSignIns, save, byGrade = false, changeTopics }: AttendanceRollProps) {
  const router = useRouter()
  const filters = useFilterParams()
  const { get, setParams } = filters
  const showNotification = useNotificationStore((s) => s.showNotification)

  // The day lives in the URL (?date=yyyy-MM-dd; today is left out).
  const today = dayKey(new Date())
  const urlDate = get('date')
  const date = isDayKey(urlDate) ? urlDate : today
  const [search, setSearch] = useDebouncedParam(filters, 'q')
  const gradeFilter = byGrade ? get('grade') : ''

  // ── Loading ───────────────────────────────────────────────────────────────
  const [roster, setRoster] = useState<LoadedRoster | null>(null)
  const [rosterFailure, setRosterFailure] = useState<LoadFailure | null>(null)
  const [rosterAttempt, setRosterAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    loadRoster().then(
      (students) => !cancelled && setRoster({ loader: loadRoster, students }),
      () => !cancelled && setRosterFailure({ loader: loadRoster, attempt: rosterAttempt }),
    )
    return () => {
      cancelled = true
    }
  }, [loadRoster, rosterAttempt])

  const [day, setDay] = useState<LoadedDay | null>(null)
  const [dayFailure, setDayFailure] = useState<LoadFailure | null>(null)
  const [dayAttempt, setDayAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    // The marks can be taken without the reports and the office's log, but never as if there were none: they are then null.
    Promise.all([loadMarks(date), loadReports(date).catch(() => null), loadSignIns(date).then(seenLines, () => null)]).then(
      ([fresh, reports, seen]) => !cancelled && setDay({ loader: loadMarks, date, ...fresh, marks: { ...fresh.saved }, typed: fresh.details, reports, seen }),
      () => !cancelled && setDayFailure({ loader: loadMarks, date, attempt: dayAttempt }),
    )
    return () => {
      cancelled = true
    }
  }, [loadMarks, loadReports, loadSignIns, date, dayAttempt])

  // The school's reasons. Without them the roll still works; a saved reason just can't be named.
  const [reasons, setReasons] = useState<AttendanceReason[]>([])
  useEffect(() => {
    let cancelled = false
    getAttendanceReasons().then(
      (list) => !cancelled && setReasons(list),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [])

  // Attendance for this day saved (or undone) through Muley, in the panel
  // beside the roll: read the day again, keeping anything marked and not saved.
  useEffect(() => {
    if (!changeTopics) return
    const mine = changeTopics(date)
    return onDataChange((topics) => {
      if (!topics.some((topic) => mine.includes(topic))) return
      loadMarks(date).then(
        (fresh) =>
          setDay((d) =>
            d && d.loader === loadMarks && d.date === date
              ? {
                  ...d,
                  ...fresh,
                  marks: withSavedElsewhere(d.marks, d.saved, fresh.saved),
                  typed: detailsSavedElsewhere({ marks: d.marks, details: d.typed, saved: d.saved, savedDetails: d.details }, fresh.details),
                }
              : d,
          ),
        () => {
          // The marks on screen stay; the next visit to the day reads them again.
        },
      )
    })
  }, [changeTopics, date, loadMarks])

  const students = roster?.loader === loadRoster ? roster.students : null
  const rosterError = !students && rosterFailure?.loader === loadRoster && rosterFailure.attempt === rosterAttempt
  // Marks can be changed and saved only once this day's own marks are on screen.
  const ready = day !== null && day.loader === loadMarks && day.date === date
  const dayError = !ready && dayFailure?.loader === loadMarks && dayFailure.date === date && dayFailure.attempt === dayAttempt
  const marks = useMemo<AttendanceMarks>(() => (ready && day ? day.marks : {}), [ready, day])
  const saved = useMemo<SavedAttendance>(() => (ready && day ? day.saved : {}), [ready, day])
  const fromGeneral = ready && day ? day.fromGeneral : NO_ONE
  const typed = ready && day ? day.typed : NO_DETAILS
  const savedDetails = ready && day ? day.details : NO_DETAILS
  const reports = ready && day ? day.reports : NO_REPORTS
  const reportsOf = useMemo(() => reportsByStudent(reports ?? NO_REPORTS), [reports])
  const reported = useMemo(() => reportedMarks(reports ?? NO_REPORTS), [reports])
  const seen = ready && day ? day.seen : null

  // ── The list ──────────────────────────────────────────────────────────────
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return (students ?? [])
      .filter((s) => !needle || s.name.toLowerCase().includes(needle))
      .filter((s) => gradeFilter === '' || String(s.grade) === gradeFilter)
      .sort((a, b) => getGradeNumericValue(a.grade) - getGradeNumericValue(b.grade) || a.name.localeCompare(b.name))
  }, [students, search, gradeFilter])
  const shownIds = useMemo(() => shown.map((s) => s.studentId), [shown])

  const sections = useMemo(() => {
    if (!byGrade) return [{ key: 'all', label: '', students: shown }]
    const groups: { key: string; label: string; students: RollStudent[] }[] = []
    for (const student of shown) {
      const key = String(student.grade)
      const last = groups[groups.length - 1]
      if (last && last.key === key) last.students.push(student)
      else groups.push({ key, label: student.grade === null ? 'No grade' : `Grade ${getGradeLabel(student.grade)}`, students: [student] })
    }
    return groups
  }, [shown, byGrade])

  const chips = useMemo(() => gradeChips(students ?? [], gradeFilter), [students, gradeFilter])

  const counts = countMarks(shownIds, marks)
  const filtering = search.trim() !== '' || gradeFilter !== ''
  const unsaved = countChanges(marks, saved, typed, savedDetails)
  const dirty = unsaved > 0

  // ── Marking ───────────────────────────────────────────────────────────────
  const pick = useCallback((studentId: string, status: AttendanceStatus) => {
    setDay((d) => {
      if (!d) return d
      const marks = toggleMark(d.marks, studentId, status)
      return { ...d, marks, typed: withReportedReasons(d.typed, marks, [studentId], reportedMarks(d.reports ?? NO_REPORTS)) }
    })
  }, [])

  const writeDetail = useCallback((studentId: string, patch: Partial<MarkDetail>) => {
    setDay((d) => (d ? { ...d, typed: { ...d.typed, [studentId]: { ...(d.typed[studentId] ?? NO_DETAIL), ...patch } } } : d))
  }, [])

  // The last "mark many present", until it is undone, saved or left.
  const [bulk, setBulk] = useState<BulkMark | null>(null)
  const markPresent = (ids: string[]) => {
    if (!ready || ids.length === 0) return
    const done = bulkPresent(marks, ids, reported)
    const changed = Object.keys(done.given)
    if (changed.length === 0) return
    setDay((d) => {
      if (!d) return d
      const next = applyBulk(d.marks, done)
      return { ...d, marks: next, typed: withReportedReasons(d.typed, next, changed, reported) }
    })
    setBulk(done)
  }
  const undo = () => {
    if (!bulk) return
    setDay((d) => (d ? { ...d, marks: undoBulk(d.marks, bulk) } : d))
    setBulk(null)
  }

  const [saving, setSaving] = useState(false)
  const submit = async () => {
    if (!ready || !day || saving) return
    const { marks: sent, typed: sentDetails } = day
    const changes = attendanceChanges(sent, day.saved, sentDetails, day.details)
    if (changes.entries.length === 0 && changes.cleared.length === 0) return
    setSaving(true)
    try {
      await save(date, changes)
      setBulk(null)
      // Anything marked while the save was on its way stays unsaved.
      setDay((d) =>
        d && d.loader === loadMarks && d.date === date
          ? {
              ...d,
              saved: savedFrom(sent),
              details: detailsFrom(sent, sentDetails),
              typed: detailsFrom(d.marks, d.typed),
              fromGeneral: fromGeneralAfterSave(d.fromGeneral, changes),
            }
          : d,
      )
      showNotification('Attendance saved successfully', 'success')
    } catch (err) {
      showNotification(messageOf(err, 'Failed to save attendance'), 'error')
    } finally {
      setSaving(false)
    }
  }

  // ── Leaving with unsaved marks ────────────────────────────────────────────
  const [leaving, setLeaving] = useState<Leaving | null>(null)
  const goToDate = (next: string) => {
    // Drop the day on screen so its unsaved marks can't come back if it is reopened before it reloads.
    setDay(null)
    setBulk(null)
    setDayFailure(null)
    setParams({ date: next !== today ? next : null })
  }
  const changeDate = (next: string) => {
    if (!isDayKey(next) || next === date || saving) return
    if (dirty) setLeaving({ date: next })
    else goToDate(next)
  }
  const discardAndLeave = () => {
    const to = leaving
    setLeaving(null)
    if (!to) return
    if ('date' in to) goToDate(to.date)
    else router.push(to.href)
  }

  useEffect(() => {
    if (!dirty) return
    // An in-app link to another page asks first. A link that stays on this
    // page (a student's profile opens over it) keeps the marks, so it is let through.
    const onClick = (e: globalThis.MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null
      if (!(a instanceof HTMLAnchorElement)) return
      const to = guardedLinkTarget(
        {
          href: a.href,
          target: a.getAttribute('target'),
          download: a.hasAttribute('download'),
          button: e.button,
          metaKey: e.metaKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          handled: a.dataset.leaveHandled === 'true',
        },
        window.location,
      )
      if (!to || a.pathname === window.location.pathname) return
      e.preventDefault()
      e.stopPropagation()
      setLeaving({ href: to })
    }
    // Closing or reloading the tab: the browser asks.
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    // On window, in the capture phase: before Next's own link handling sees the click.
    window.addEventListener('click', onClick, true)
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [dirty])

  // ── Render ────────────────────────────────────────────────────────────────
  const total = students?.length ?? 0
  const mixedGrades = chips.length > 2
  // The counts mean something only once both the students and the day's marks are in.
  const counted = Boolean(students) && ready && total > 0
  const saveNote = !ready
    ? ''
    : dirty
      ? `${unsaved} unsaved ${unsaved === 1 ? 'change' : 'changes'}`
      : Object.keys(saved).length > 0
        ? 'All marks saved'
        : 'Nothing marked yet'

  return (
    <>
      <PageHeader
        title={title}
        meta={subtitle}
        back={back && <HeaderBack to={back.to}>{back.label}</HeaderBack>}
        actions={(
          <>
            {extra}
            <DayStepper label="Attendance date" date={date} today={today} onChange={changeDate} disabled={saving} />
          </>
        )}
      />

      <div className={PAGE_GUTTER}>
        {/* Pinned from tablet width up; on a phone it would take too much of the screen. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-white pb-2 pt-1 sm:sticky sm:top-page-bar sm:z-10">
          <SearchField label="Find a student" value={search} onChange={setSearch} className="w-full sm:w-56" />
          {byGrade && chips.length > 2 && <FilterChips label="Grade" options={chips} value={gradeFilter} onChange={(v) => setParams({ grade: v })} />}
          <p className="text-sm text-slate-600 sm:ml-auto" role="status">
            {counted && (
              <>
                <Count n={counts.PRESENT} /> present · <Count n={counts.LATE} /> late · <Count n={counts.ABSENT} /> absent · <Count n={counts.unmarked} /> not marked
              </>
            )}
          </p>
          {filtering && students && (
            <p className="flex w-full items-center gap-3 text-sm text-slate-500">
              Showing {shown.length} of {total} students
              <button type="button" onClick={() => setParams({ q: null, grade: null })} className={textButton}>
                Clear filters
              </button>
            </p>
          )}
        </div>

        <div>
          <div>
            {dayError && (
              <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-rose-100 bg-rose-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-sm text-rose-900">
                  <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-rose-500" aria-hidden />
                  <span>This day&apos;s attendance couldn&apos;t be loaded, so marks can&apos;t be changed yet.</span>
                </p>
                <button type="button" onClick={() => setDayAttempt((n) => n + 1)} className={headerButton}>
                  Try again
                </button>
              </div>
            )}

            {ready && reports === null && (
              <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900" role="status">
                What families reported for this day couldn&apos;t be loaded, so check before marking everyone present.
                <button
                  type="button"
                  onClick={() => loadReports(date).then((fresh) => setDay((d) => (d && d.loader === loadMarks && d.date === date ? { ...d, reports: fresh } : d)), () => {})}
                  className="cursor-pointer rounded font-medium underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  Try again
                </button>
              </p>
            )}
            {ready && seen === null && (
              <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900" role="status">
                Who the office signed in or out on this day couldn&apos;t be loaded.
                <button
                  type="button"
                  onClick={() => loadSignIns(date).then((fresh) => setDay((d) => (d && d.loader === loadMarks && d.date === date ? { ...d, seen: seenLines(fresh) } : d)), () => {})}
                  className="cursor-pointer rounded font-medium underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
                >
                  Try again
                </button>
              </p>
            )}

            {rosterError ? (
              <EmptyState
                icon={ExclamationTriangleIcon}
                iconClassName="text-rose-400"
                title="The students couldn't be loaded"
                description="Check your connection and try again."
                action={
                  <button type="button" onClick={() => setRosterAttempt((n) => n + 1)} className={headerButton}>
                    Try again
                  </button>
                }
              />
            ) : !students ? (
              <div className="flex justify-center py-16">
                <Spinner size="lg" />
              </div>
            ) : total === 0 ? (
              <EmptyState
                icon={UserGroupIcon}
                title="No students yet"
                description={byGrade ? 'Students appear here once they are added to the school.' : 'Students appear here once they are enrolled in this class.'}
              />
            ) : shown.length === 0 ? (
              <EmptyState
                icon={MagnifyingGlassIcon}
                title="No students match"
                description="Try another name or grade."
                action={
                  <button type="button" onClick={() => setParams({ q: null, grade: null })} className={headerButton}>
                    Clear filters
                  </button>
                }
              />
            ) : (
              <div className={`space-y-4 transition-opacity ${ready ? '' : 'opacity-60'}`} aria-busy={!ready}>
                {sections.map((section) => {
                  const ids = section.students.map((s) => s.studentId)
                  const rest = byGrade ? unmarkedOf(marks, ids) : []
                  return (
                    <section key={section.key} aria-label={section.label || undefined}>
                      {byGrade && (
                        <div className="flex min-h-10 items-center gap-2 border-b border-slate-300">
                          <h2 className="text-sm font-semibold text-slate-900">{section.label}</h2>
                          <span className="text-sm tabular-nums text-slate-500">
                            {ids.length - rest.length} of {ids.length} marked
                          </span>
                          {ready && rest.length > 0 && (
                            <button type="button" onClick={() => markPresent(rest)} aria-label={`Mark the rest of ${section.label} present`} className={`ml-auto ${textButton}`}>
                              {rest.length === ids.length ? 'Mark all present' : 'Mark rest present'}
                            </button>
                          )}
                        </div>
                      )}
                      <ul className={byGrade ? '' : 'border-t border-line'}>
                        {section.students.map((student) => (
                          <StudentRow
                            // Per day, so an open reason box closes when the day changes.
                            key={`${date}:${student.studentId}`}
                            student={student}
                            status={marks[student.studentId] ?? null}
                            fromGeneral={showsGeneralMark(student.studentId, marks, { saved, fromGeneral, details: savedDetails }, typed)}
                            disabled={!ready}
                            showGrade={!byGrade && mixedGrades}
                            detail={typed[student.studentId] ?? NO_DETAIL}
                            reasons={reasons}
                            reports={reportsOf[student.studentId] ?? NO_REPORTS}
                            said={reported[student.studentId]}
                            seen={seen?.[student.studentId] ?? ''}
                            onPick={pick}
                            onDetail={writeDetail}
                          />
                        ))}
                      </ul>
                    </section>
                  )
                })}
                {note && <p className="text-sm text-slate-500">{note}</p>}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Actions, always in reach */}
      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-line bg-white lg:left-sidebar">
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 ${PAGE_GUTTER}`}>
          <p className={`flex min-w-0 flex-1 items-center gap-1.5 text-sm ${dirty ? 'text-slate-900' : 'text-slate-500'}`} role="status">
            {!dirty && ready && Object.keys(saved).length > 0 && <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />}
            {bulk && dirty ? bulkWords(bulk) : saveNote}
            {bulk && dirty && (
              <button type="button" onClick={undo} disabled={saving} className={textButton}>
                Undo
              </button>
            )}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => markPresent(shownIds)} disabled={!ready || saving || Object.keys(bulkPresent(marks, shownIds, reported).given).length === 0} className={headerButton}>
              Mark all present
            </button>
            <button type="button" onClick={submit} disabled={!ready || !dirty || saving} className={headerPrimary}>
              {saving ? 'Saving…' : <span>Save<span className="max-sm:hidden"> attendance</span></span>}
            </button>
          </div>
        </div>
      </div>

      <Modal isOpen={leaving !== null} onClose={() => setLeaving(null)} size="md">
        <ModalHeader title="Discard changes?" subtitle={longDay(date)} icon={ExclamationTriangleIcon} tone="warning" />
        <ModalBody>
          <ConfirmBody tone="warning">
            {unsaved === 1 ? '1 change' : `${unsaved} changes`} to this day&apos;s attendance {unsaved === 1 ? "hasn't" : "haven't"} been saved.
            Leaving now loses {unsaved === 1 ? 'it' : 'them'}.
          </ConfirmBody>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={() => setLeaving(null)}>
            Keep editing
          </Button>
          <Button type="button" variant="warning" onClick={discardAndLeave}>
            Discard changes
          </Button>
        </ModalFooter>
      </Modal>
    </>
  )
}
