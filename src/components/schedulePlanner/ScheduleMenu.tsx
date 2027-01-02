'use client'

// "Today's schedule" in the sidebar, reachable from anywhere in the app.
//
// Teaching staff (teachers, and admins who also teach): today's own periods
// at a glance, linking to /my-schedule. Renders nothing when they have no
// sessions, so schools not using the planner see no change. An admin who
// teaches also gets a link to the whole school.
//
// Other admins: the whole school — who is in class now and who is up next —
// linking to the whole-school timetable. Always shown, so an unpublished
// timetable is visible as a prompt rather than a missing row.

import React, { useEffect, useMemo } from 'react'
import Link from 'next/link'
import { CalendarDaysIcon, ArrowRightIcon } from '@heroicons/react/24/outline'
import { useMyScheduleStore } from '@/store/useMyScheduleStore'
import { useSchoolScheduleStore } from '@/store/useSchoolScheduleStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useUserStore } from '@/store/useUserStore'
import { can, isTeachingStaff } from '@/lib/permissions'
import { dayLabel, formatMin } from './timeUtils'
import { SCHOOL_SCHEDULE_PATH, closureOn, isoDayOf, sessionClassLine, sessionsOn } from './myScheduleUtils'
import { useMinuteOfDay } from './useMinuteOfDay'
import SchoolNowList from './SchoolNowList'
import SidebarPopover from '@/components/sidebar/SidebarPopover'
import { rowClass, RowIconTile } from '@/components/sidebar/rows'

const ScheduleMenu: React.FC = () => {
  const user = useUserStore((s) => s.user)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  const teachingStaff = isTeachingStaff(user)
  // The school view: an admin with no day of their own.
  const isAdmin = user?.role === 'ADMIN' && !teachingStaff
  const mine = useMyScheduleStore()
  const school = useSchoolScheduleStore()
  const { data, loaded } = isAdmin ? school : mine
  const load = isAdmin ? school.load : mine.load
  const nowMin = useMinuteOfDay()
  // The planner link is for whoever can open it (scheduling).
  const canPlan = can(user, 'scheduling')

  useEffect(() => {
    if (!user?.id || user.role === 'PARENT') return
    // Switching the school year changes which schedule is published.
    load(true)
  }, [user?.id, user?.role, selectedYearId, load])

  const today = useMemo(() => new Date(), [])
  const todayIso = isoDayOf(today)
  const closure = data ? closureOn(data.closures, today) : null
  const todaySessions = data ? sessionsOn(data.sessions, todayIso) : []

  if (isAdmin ? !loaded : !data || data.sessions.length === 0) return null

  const published = Boolean(data?.schedule)
  const live = todaySessions.length > 0 && !closure

  return (
    <SidebarPopover
      label="Today’s schedule"
      width={360}
      trigger={(props) => (
        <button {...props} className={rowClass()}>
          <RowIconTile path="/my-schedule" icon={CalendarDaysIcon} />
          <span className="min-w-0 flex-1 truncate">Today’s schedule</span>
          {live && <span className="h-2 w-2 shrink-0 rounded-full bg-(--side-badge)"><span className="sr-only">Classes today</span></span>}
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-4 py-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-900">
              Today · {dayLabel(todayIso)}
              {isAdmin && <span className="font-normal text-slate-500"> · Whole school</span>}
            </p>
            {data?.schedule && <p className="text-xs text-slate-500">{data.schedule.name}</p>}
          </div>

          <div className="max-h-96 overflow-y-auto p-2">
            {isAdmin && !published ? (
              <div className="px-3 py-6 text-center">
                <p className="text-sm font-medium text-slate-700">No timetable published yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Publish one in the schedule planner to see who is teaching where.
                </p>
              </div>
            ) : closure ? (
              <div className="m-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-3">
                <p className="text-sm font-semibold text-amber-900">School closed</p>
                <p className="text-xs text-amber-700">{closure.title}</p>
              </div>
            ) : isAdmin ? (
              <SchoolNowList sessions={todaySessions} nowMin={nowMin} compact />
            ) : todaySessions.length === 0 ? (
              <p className="px-3 py-6 text-sm text-slate-400 text-center">
                Nothing scheduled today.
              </p>
            ) : (
              todaySessions.map((s) => (
                <div key={s.sessionId} className="flex items-start gap-3 px-3 py-2 rounded-xl hover:bg-slate-50">
                  <div className="w-16 shrink-0 text-xs text-slate-500 pt-0.5">
                    {formatMin(s.startMin)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{s.courseName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {sessionClassLine(s)}
                      {s.roomName ? ` · ${s.roomName}` : ''}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          <Link
            href={
              isAdmin
                ? published || !canPlan
                  ? SCHOOL_SCHEDULE_PATH
                  : '/admin-panel/schedule-planner'
                : '/my-schedule'
            }
            onClick={close}
            className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-sm font-medium text-cyan-700 hover:bg-fill"
          >
            {isAdmin ? (published || !canPlan ? 'View whole-school schedule' : 'Open the schedule planner') : 'View full schedule'}
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
          {user?.role === 'ADMIN' && !isAdmin && (
            <Link
              href={SCHOOL_SCHEDULE_PATH}
              onClick={close}
              className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Whole-school schedule
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          )}
        </>
      )}
    </SidebarPopover>
  )
}

export default ScheduleMenu
