'use client'

// Staff attendance for admins. Three ways in: the pay period (what payroll
// needs — everyone's hours to a pay day, step back and forth between pay
// days), the month (each person's calendar with their work days and hours
// per day) and check-ins (one day's real arrival and leaving times, with the
// fix window). They share the overview strip and the staff filter; the first
// two share the day editor. Filters live in the URL so Back/refresh/share restore them.
// On a desktop the header and overview stay put and the list scrolls inside
// its card; on a phone the whole page scrolls.

import React, { useEffect, useState, useCallback, useMemo, Suspense } from 'react'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import { useUserStore } from '@/store/useUserStore'
import Spinner from '@/components/Spinner'
import EmptyState from '@/components/ui/EmptyState'
import EditAttendanceModal from '@/components/teacherAttendance/EditAttendanceModal'
import PayScheduleModal from '@/components/teacherAttendance/PayScheduleModal'
import AttendanceOverview from '@/components/teacherAttendance/AttendanceOverview'
import PeriodSwitcher from '@/components/teacherAttendance/PeriodSwitcher'
import MonthSwitcher from '@/components/teacherAttendance/MonthSwitcher'
import StaffPicker, { type StaffOption } from '@/components/teacherAttendance/StaffPicker'
import PayPeriodTable from '@/components/teacherAttendance/PayPeriodTable'
import StaffMonthRow from '@/components/teacherAttendance/StaffMonthRow'
import StaffCalendarModal from '@/components/teacherAttendance/StaffCalendarModal'
import MarkDayModal, { type MarkDayFailure, type MarkDayPayload } from '@/components/teacherAttendance/MarkDayModal'
import LinkSheetModal from '@/components/googleSheets/LinkSheetModal'
import SheetSyncStatus from '@/components/googleSheets/SheetSyncStatus'
import { useGoogleOAuthOutcome } from '@/components/googleSheets/useGoogleOAuthOutcome'
import CheckInBoard from '@/components/staffCheckIn/CheckInBoard'
import FixDayModal from '@/components/staffCheckIn/FixDayModal'
import CheckInSettingsModal from '@/components/staffCheckIn/CheckInSettingsModal'
import CheckInExportModal from '@/components/staffCheckIn/CheckInExportModal'
import type { BoardPerson } from '@/services/types/staffCheckIn'
import { editableStatus, errorMessage, shiftDate, staffName, todayKey } from '@/components/teacherAttendance/payPeriodFormat'
import {
  getAllTeacherAttendance,
  updateTeacherRecord,
  deleteTeacherRecord,
  downloadAttendancePDF,
  setWorkDays,
  resetWorkDays,
  setHoursPerDay,
  resetHoursPerDay,
  getPayPeriodContaining,
  savePaySchedule,
  deletePaySchedule,
  staffHoursSheetTarget,
} from '@/services/teacherAttendanceService'
import type {
  AttendanceRecord,
  TeacherAttendanceData,
  PaySchedule,
  PayPeriod,
  PaySchedulePayload,
} from '@/services/types/teacherAttendance'
import { format, addMonths, subMonths, parseISO } from 'date-fns'
import {
  IdentificationIcon,
  ArrowDownTrayIcon,
  Cog6ToothIcon,
  BanknotesIcon,
  CalendarDaysIcon,
  ExclamationTriangleIcon,
  UsersIcon,
  XMarkIcon,
  WifiIcon,
  TableCellsIcon,
} from '@heroicons/react/24/outline'
import { useFilterParams } from '@/hooks/useFilterParams'
import { useNotificationStore } from '@/store/useNotificationStore'

type View = 'period' | 'month' | 'checkins'

interface EditTarget {
  teacherId: string
  date: string
  status: 'PRESENT' | 'ABSENT' | null
  notes: string | null
  hours: number | null
  usualHours: number
  /** Set when the day is a paid holiday with no record of its own. */
  holidayName: string | null
}

const secondaryButton =
  'inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500'
const primaryButton =
  'inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition-all hover:from-cyan-600 hover:to-teal-600 disabled:opacity-50 cursor-pointer active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2'

function StaffAttendanceContent() {
  const user = useUserStore((s) => s.user)
  const showNotification = useNotificationStore((s) => s.showNotification)
  const { get, setParams } = useFilterParams()
  // "Connect Google" (in the sheet modal) round-trips through this page.
  useGoogleOAuthOutcome()

  const viewParam = get('view')
  const view: View = viewParam === 'month' || viewParam === 'checkins' ? viewParam : 'period'
  const dayParam = get('day') // the check-ins day; empty = today
  const paydayParam = get('payday') // any date inside the period to show; empty = today
  const monthParam = get('month')
  const currentMonth = monthParam ? new Date(monthParam + '-01T00:00:00') : new Date()
  const monthStr = format(currentMonth, 'yyyy-MM')
  const selectedTeacherId = get('teacher')

  // Pay period (also feeds the overview strip, whichever view is open)
  const [schedule, setSchedule] = useState<PaySchedule | null>(null)
  const [period, setPeriod] = useState<PayPeriod | null>(null)
  const [periodLoading, setPeriodLoading] = useState(true)
  const [periodError, setPeriodError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // Month
  const [monthTeachers, setMonthTeachers] = useState<TeacherAttendanceData[]>([])
  const [monthLoading, setMonthLoading] = useState(false)
  const [monthError, setMonthError] = useState<string | null>(null)
  const [openRows, setOpenRows] = useState<Set<string>>(new Set())

  // Modals
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null)
  const [markDay, setMarkDay] = useState<{ teacherIds: string[]; date?: string } | null>(null)
  const [calendarFor, setCalendarFor] = useState<string | null>(null)
  // Bumped after every save so the calendar modal refetches its month.
  const [dataVersion, setDataVersion] = useState(0)
  const [downloading, setDownloading] = useState(false)

  // Check-ins: the fix window, settings and export. `boardVersion` makes the
  // list read again after a fix or a settings change.
  const [fixTarget, setFixTarget] = useState<{ person: BoardPerson; date: string } | null>(null)
  const [checkInSettingsOpen, setCheckInSettingsOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [boardVersion, setBoardVersion] = useState(0)

  // Google Sheet of hours by pay day. `sheetRefreshKey` nudges the status
  // pill to refetch after the modal changes the link or an edit queues a sync.
  const sheetTarget = useMemo(() => staffHoursSheetTarget(), [])
  const [sheetModalOpen, setSheetModalOpen] = useState(false)
  const [sheetRefreshKey, setSheetRefreshKey] = useState(0)

  const loadPeriod = useCallback(async () => {
    setPeriodLoading(true)
    setPeriodError(null)
    try {
      const res = await getPayPeriodContaining(paydayParam || undefined)
      setSchedule(res.data.schedule)
      setPeriod(res.data.periods[0] ?? null)
    } catch (err) {
      setPeriodError(errorMessage(err, 'Could not load the pay period'))
    } finally {
      setPeriodLoading(false)
    }
  }, [paydayParam])

  const loadMonth = useCallback(async () => {
    if (!user.school) return
    setMonthLoading(true)
    setMonthError(null)
    try {
      const res = await getAllTeacherAttendance(user.school, monthStr)
      setMonthTeachers(res.data.teachers)
      setSchedule(res.data.paySchedule ?? null)
    } catch (err) {
      setMonthError(errorMessage(err, 'Could not load this month'))
    } finally {
      setMonthLoading(false)
    }
  }, [user.school, monthStr])

  useEffect(() => {
    if (user.id) loadPeriod()
  }, [user.id, loadPeriod])

  useEffect(() => {
    if (user.id && view === 'month') loadMonth()
  }, [user.id, view, loadMonth])

  // A single filtered person opens by default; a whole school stays folded.
  useEffect(() => {
    setOpenRows(selectedTeacherId ? new Set([selectedTeacherId]) : new Set())
    setExpandedId(selectedTeacherId || null)
  }, [selectedTeacherId, monthStr, paydayParam])

  const reload = useCallback(async () => {
    setDataVersion((v) => v + 1)
    // Every save queues a sheet sync; let the pill show "Syncing…" right away.
    setSheetRefreshKey((k) => k + 1)
    await Promise.all([loadPeriod(), view === 'month' ? loadMonth() : Promise.resolve()])
  }, [loadPeriod, loadMonth, view])

  // ── Derived ──────────────────────────────────────────────────────────
  const allStaff: TeacherAttendanceData[] = period?.teachers ?? monthTeachers
  const staffOptions: StaffOption[] = useMemo(
    () =>
      [...allStaff]
        .map((t) => ({ id: t.teacherId, name: staffName(t) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allStaff]
  )
  const filterTo = <T extends { teacherId: string }>(list: T[]) =>
    selectedTeacherId ? list.filter((t) => t.teacherId === selectedTeacherId) : list
  const periodTeachers = filterTo(period?.teachers ?? [])
  const visibleMonthTeachers = filterTo(monthTeachers)
  const selectedStaff = staffOptions.find((s) => s.id === selectedTeacherId) ?? null

  const today = todayKey()
  const isCurrentPeriod = !!period && period.startDate <= today && today <= period.endDate

  // The PDF is by month: in pay-period view that is the month the pay day
  // falls in (so its "hours by pay day" table is in there), otherwise the
  // month on screen.
  const pdfMonth = view === 'period' && period ? parseISO(period.payDate) : currentMonth
  const pdfMonthLabel = format(pdfMonth, 'MMMM yyyy')

  // ── Handlers ─────────────────────────────────────────────────────────
  const openEditor = (teacher: TeacherAttendanceData, date: string, record: AttendanceRecord | null) =>
    setEditTarget({
      teacherId: teacher.teacherId,
      date,
      status: editableStatus(record?.status),
      notes: record?.notes ?? null,
      hours: record?.hours ?? null,
      usualHours: teacher.hoursPerDay,
      holidayName: record?.status === 'HOLIDAY' ? record.holidayName || 'Paid holiday' : null,
    })

  const handleMonthDayClick = (teacher: TeacherAttendanceData, date: string) => {
    const record = teacher.records.find((r) => r.attendanceDate.substring(0, 10) === date) ?? null
    openEditor(teacher, date, record)
  }

  const handleEditSave = async (status: 'PRESENT' | 'ABSENT', notes: string | null, hours?: number | null) => {
    if (!editTarget) return
    try {
      await updateTeacherRecord(editTarget.teacherId, editTarget.date, status, notes, hours ?? null)
      setEditTarget(null)
      showNotification('Attendance saved', 'success')
      await reload()
    } catch (err) {
      showNotification(errorMessage(err, 'Could not save attendance'), 'error')
    }
  }

  const handleEditDelete = async () => {
    if (!editTarget) return
    try {
      await deleteTeacherRecord(editTarget.teacherId, editTarget.date)
      setEditTarget(null)
      showNotification('Record removed', 'success')
      await reload()
    } catch (err) {
      showNotification(errorMessage(err, 'Could not remove the record'), 'error')
    }
  }

  const handleMarkDay = async (payload: MarkDayPayload): Promise<MarkDayFailure[]> => {
    const names = new Map(staffOptions.map((s) => [s.id, s.name]))
    const results = await Promise.allSettled(
      payload.teacherIds.map((id) => updateTeacherRecord(id, payload.date, payload.status, payload.notes, payload.hours))
    )
    const failed: MarkDayFailure[] = []
    results.forEach((r, i) => {
      if (r.status === 'rejected') {
        const teacherId = payload.teacherIds[i]
        failed.push({ teacherId, name: names.get(teacherId) ?? 'Staff member', message: errorMessage(r.reason, 'Could not save') })
      }
    })
    const saved = results.length - failed.length
    if (saved > 0) {
      const verb = payload.status === 'PRESENT' ? 'present' : 'absent'
      showNotification(`Marked ${saved} ${saved === 1 ? 'person' : 'people'} ${verb}`, 'success')
      await reload()
    }
    if (failed.length === 0) setMarkDay(null)
    return failed
  }

  // Work days and hours change what every day is worth, so reload after.
  const withReload = (label: string, action: () => Promise<unknown>) => async () => {
    try {
      await action()
      showNotification(label, 'success')
      await reload()
    } catch (err) {
      showNotification(errorMessage(err, 'Something went wrong'), 'error')
      throw err
    }
  }

  const handleSavePaySchedule = async (payload: PaySchedulePayload) => {
    await savePaySchedule(payload)
    showNotification('Pay schedule saved', 'success')
    setScheduleModalOpen(false)
    await reload()
  }

  const handleDeletePaySchedule = async () => {
    await deletePaySchedule()
    showNotification('Pay schedule removed', 'success')
    setScheduleModalOpen(false)
    await reload()
  }

  const handleDownloadPDF = async () => {
    if (!user.school) return
    setDownloading(true)
    try {
      await downloadAttendancePDF(user.school, format(pdfMonth, 'yyyy-MM'), selectedTeacherId || undefined)
    } catch {
      showNotification('Could not generate the PDF', 'error')
    } finally {
      setDownloading(false)
    }
  }

  const toggleRow = (id: string) =>
    setOpenRows((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const noSchedule = !periodLoading && !periodError && !schedule

  // ── Shared empty states ──────────────────────────────────────────────
  const loadError = (title: string, message: string | null, onRetry: () => void) => (
    <EmptyState
      icon={ExclamationTriangleIcon}
      iconClassName="text-rose-300"
      title={title}
      description={message ?? undefined}
      action={
        <button type="button" onClick={onRetry} className={secondaryButton}>
          Try again
        </button>
      }
    />
  )
  const noStaff = (scope: string) => (
    <EmptyState
      icon={UsersIcon}
      title={selectedTeacherId ? `That person is not on staff${scope}` : 'No staff yet'}
      description={selectedTeacherId ? 'Pick someone else, or show everyone.' : 'Staff appear here once their accounts are approved.'}
      action={
        selectedTeacherId ? (
          <button type="button" onClick={() => setParams({ teacher: null })} className={secondaryButton}>
            Show all staff
          </button>
        ) : undefined
      }
    />
  )
  const spinner = (
    <div className="flex justify-center py-16">
      <Spinner size="lg" />
    </div>
  )

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-72 pt-20 min-h-screen lg:h-screen flex flex-col bg-slate-50">
        <div className="flex flex-col flex-1 lg:min-h-0 p-4 lg:p-8 max-w-6xl mx-auto w-full">
          {/* Header */}
          <div className="flex-shrink-0 mb-5 flex flex-col gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                <IdentificationIcon className="w-7 h-7 text-cyan-500" />
                Staff Attendance
              </h1>
              <p className="text-slate-500 mt-1">Hours worked to each pay day, and every person&apos;s calendar</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SheetSyncStatus target={sheetTarget} refreshKey={sheetRefreshKey} onOpenSettings={() => setSheetModalOpen(true)} radius="xl" />
              <button type="button" onClick={() => setScheduleModalOpen(true)} className={secondaryButton} title="When staff are paid">
                <Cog6ToothIcon className="h-4 w-4" />
                Pay schedule
              </button>
              <button type="button" onClick={() => setCheckInSettingsOpen(true)} className={secondaryButton} title="Where staff can check in, and when they're expected">
                <WifiIcon className="h-4 w-4" />
                Check-in settings
              </button>
              <button type="button" onClick={() => setExportOpen(true)} className={secondaryButton} title="Real arrival and leaving times, as Excel or CSV">
                <TableCellsIcon className="h-4 w-4" />
                Export check-in times
              </button>
              <button
                type="button"
                onClick={handleDownloadPDF}
                disabled={downloading || staffOptions.length === 0}
                className={secondaryButton}
                title={`${pdfMonthLabel}: the month grid${selectedStaff ? ` for ${selectedStaff.name}` : ''}, plus hours worked to each pay day in it`}
              >
                <ArrowDownTrayIcon className="h-4 w-4" />
                {downloading ? 'Generating…' : 'Download PDF'}
              </button>
              <button
                type="button"
                onClick={() => setMarkDay({ teacherIds: selectedTeacherId ? [selectedTeacherId] : [] })}
                disabled={staffOptions.length === 0}
                className={primaryButton}
              >
                <CalendarDaysIcon className="h-4 w-4" />
                Mark a day
              </button>
            </div>
          </div>

          {/* Overview strip */}
          <div className="flex-shrink-0 mb-5">
            {noSchedule ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <BanknotesIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-800">No pay schedule yet</p>
                    <p className="text-xs text-slate-500">Set when staff are paid to see hours worked to each pay day.</p>
                  </div>
                </div>
                <button type="button" onClick={() => setScheduleModalOpen(true)} className={`${primaryButton} self-start sm:self-auto`}>
                  <Cog6ToothIcon className="h-4 w-4" />
                  Set up pay schedule
                </button>
              </div>
            ) : periodError ? (
              <div className="flex flex-col gap-3 rounded-2xl border border-rose-100 bg-rose-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3 text-sm text-rose-900">
                  <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-rose-500" />
                  {periodError}
                </div>
                <button type="button" onClick={loadPeriod} className={`${secondaryButton} self-start sm:self-auto`}>
                  Try again
                </button>
              </div>
            ) : (
              <AttendanceOverview period={period} teachers={periodTeachers} loading={periodLoading} />
            )}
          </div>

          {/* Toolbar (fixed) + list (scrolls on desktop) */}
          <div className="flex flex-col flex-1 lg:min-h-0 bg-white rounded-2xl shadow-sm border border-slate-100">
            <div className="flex-shrink-0 flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="View">
                  {(
                    [
                      { key: 'period', label: 'Pay period' },
                      { key: 'month', label: 'Month' },
                      { key: 'checkins', label: 'Check-ins' },
                    ] as { key: View; label: string }[]
                  ).map((o) => {
                    const on = view === o.key
                    return (
                      <button
                        key={o.key}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        onClick={() => setParams({ view: o.key === 'period' ? null : o.key })}
                        className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                          on ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {o.label}
                      </button>
                    )
                  })}
                </div>

                {view === 'checkins' ? null : view === 'period' ? (
                  <PeriodSwitcher
                    period={period}
                    isCurrent={isCurrentPeriod}
                    disabled={periodLoading || !schedule}
                    onPrev={() => period && setParams({ payday: shiftDate(period.startDate, -1) })}
                    onNext={() => period && setParams({ payday: shiftDate(period.endDate, 1) })}
                    onCurrent={() => setParams({ payday: null })}
                  />
                ) : (
                  <MonthSwitcher
                    month={currentMonth}
                    onPrev={() => setParams({ month: format(subMonths(currentMonth, 1), 'yyyy-MM') })}
                    onNext={() => setParams({ month: format(addMonths(currentMonth, 1), 'yyyy-MM') })}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {view === 'month' && visibleMonthTeachers.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenRows(openRows.size === visibleMonthTeachers.length ? new Set() : new Set(visibleMonthTeachers.map((t) => t.teacherId)))
                    }
                    className="rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                  >
                    {openRows.size === visibleMonthTeachers.length ? 'Collapse all' : 'Expand all'}
                  </button>
                )}
                <StaffPicker
                  options={staffOptions}
                  value={selectedTeacherId}
                  onChange={(id) => setParams({ teacher: id || null })}
                  className="min-w-0 flex-1 sm:flex-none sm:w-60"
                />
                {selectedTeacherId && (
                  <button
                    type="button"
                    onClick={() => setParams({ teacher: null })}
                    className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer active:scale-[0.98]"
                  >
                    <XMarkIcon className="h-4 w-4" />
                    Clear filter
                  </button>
                )}
              </div>
            </div>

            <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
              {view === 'checkins' ? (
                <CheckInBoard
                  date={dayParam || null}
                  onDateChange={(day) => setParams({ day })}
                  teacherId={selectedTeacherId || null}
                  onOpenPerson={(person, date) => setFixTarget({ person, date })}
                  onOpenSettings={() => setCheckInSettingsOpen(true)}
                  version={boardVersion}
                />
              ) : view === 'period' ? (
                noSchedule ? (
                  <EmptyState
                    icon={BanknotesIcon}
                    title="Pay periods appear once there is a pay schedule"
                    description="Until then, the month view still has everyone's calendar."
                    action={
                      <button type="button" onClick={() => setParams({ view: 'month' })} className={secondaryButton}>
                        Open month view
                      </button>
                    }
                  />
                ) : periodLoading ? (
                  spinner
                ) : periodError || !period ? (
                  loadError('Could not load this pay period', periodError, loadPeriod)
                ) : periodTeachers.length === 0 ? (
                  noStaff(' this period')
                ) : (
                  <PayPeriodTable
                    period={period}
                    teachers={periodTeachers}
                    expandedId={expandedId}
                    onToggle={(id) => setExpandedId((cur) => (cur === id ? null : id))}
                    onEditDay={(teacher, record) => openEditor(teacher, record.attendanceDate.substring(0, 10), record)}
                    onMarkDay={(teacher) => setMarkDay({ teacherIds: [teacher.teacherId] })}
                    onOpenCalendar={(teacher) => setCalendarFor(teacher.teacherId)}
                  />
                )
              ) : monthLoading ? (
                spinner
              ) : monthError ? (
                loadError('Could not load this month', monthError, loadMonth)
              ) : visibleMonthTeachers.length === 0 ? (
                noStaff('')
              ) : (
                <ul className="divide-y divide-slate-100">
                  {visibleMonthTeachers.map((teacher) => (
                    <StaffMonthRow
                      key={teacher.teacherId}
                      teacher={teacher}
                      month={currentMonth}
                      open={openRows.has(teacher.teacherId)}
                      onToggle={() => toggleRow(teacher.teacherId)}
                      onDayClick={(date) => handleMonthDayClick(teacher, date)}
                      onSaveWorkDays={(days) => withReload('Work days saved', () => setWorkDays(teacher.teacherId, days))()}
                      onResetWorkDays={withReload('Work days reset to the schedule planner', () => resetWorkDays(teacher.teacherId))}
                      onSaveHoursPerDay={(hours) => withReload('Hours per day saved', () => setHoursPerDay(teacher.teacherId, hours))()}
                      onResetHoursPerDay={withReload('Hours per day reset to the school default', () => resetHoursPerDay(teacher.teacherId))}
                    />
                  ))}
                </ul>
              )}
            </div>

            <p className="flex-shrink-0 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-400 sm:px-5">
              {view === 'checkins' ? (
                <>Times are stamped by SchoolMule when staff tap Check in and Check out. Open a row to add, change or remove a tap, with a reason. Pay stays as hours per day.</>
              ) : (<>
              Download PDF gives {pdfMonthLabel}: the month grid{selectedStaff ? ` for ${selectedStaff.name}` : ' for everyone'}, plus hours worked to each pay day in it.
              </>)}
            </p>
          </div>
        </div>
      </main>

      <StaffCalendarModal
        teacherId={calendarFor}
        school={user.school ?? ''}
        staff={staffOptions}
        initialMonth={pdfMonth}
        dataVersion={dataVersion}
        onClose={() => setCalendarFor(null)}
        onChangePerson={setCalendarFor}
        onDayClick={openEditor}
        onSaveWorkDays={(id, days) => withReload('Work days saved', () => setWorkDays(id, days))()}
        onResetWorkDays={(id) => withReload('Work days reset to the schedule planner', () => resetWorkDays(id))()}
        onSaveHoursPerDay={(id, hours) => withReload('Hours per day saved', () => setHoursPerDay(id, hours))()}
        onResetHoursPerDay={(id) => withReload('Hours per day reset to the school default', () => resetHoursPerDay(id))()}
      />

      <EditAttendanceModal
        isOpen={!!editTarget}
        date={editTarget?.date ?? ''}
        currentStatus={editTarget?.status ?? null}
        currentNotes={editTarget?.notes ?? null}
        allowHours
        currentHours={editTarget?.hours ?? null}
        usualHours={editTarget?.usualHours}
        holidayName={editTarget?.holidayName ?? null}
        onSave={handleEditSave}
        onDelete={handleEditDelete}
        onClose={() => setEditTarget(null)}
      />

      <MarkDayModal
        isOpen={!!markDay}
        staff={staffOptions}
        initialTeacherIds={markDay?.teacherIds}
        initialDate={markDay?.date}
        onSubmit={handleMarkDay}
        onClose={() => setMarkDay(null)}
      />

      <PayScheduleModal
        isOpen={scheduleModalOpen}
        schedule={schedule}
        onSave={handleSavePaySchedule}
        onDelete={handleDeletePaySchedule}
        onClose={() => setScheduleModalOpen(false)}
      />

      <FixDayModal
        target={fixTarget}
        onClose={() => setFixTarget(null)}
        onChanged={() => {
          setBoardVersion((v) => v + 1)
          void reload()
        }}
      />

      <CheckInSettingsModal
        isOpen={checkInSettingsOpen}
        onClose={() => setCheckInSettingsOpen(false)}
        onChanged={() => setBoardVersion((v) => v + 1)}
      />

      <CheckInExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        today={today}
        period={period}
      />

      <LinkSheetModal
        target={sheetTarget}
        isOpen={sheetModalOpen}
        onClose={() => setSheetModalOpen(false)}
        onChanged={() => setSheetRefreshKey((k) => k + 1)}
      />
    </>
  )
}

export default function StaffAttendancePage() {
  return (
    <Suspense fallback={<main className="lg:ml-72 pt-20 min-h-screen bg-slate-50" />}>
      <StaffAttendanceContent />
    </Suspense>
  )
}
