'use client'

// Beside Print on the describe page's timetable: keep this option as a draft (then download it with
// the planner's own PDF, PNG and Word export), or open all the options in the Schedule Planner.

import React, { useState } from 'react'
import Link from 'next/link'
import { BTN_OUTLINE, BTN_SECONDARY } from '@/components/timetableGenerator/FlowBar'
import { errorMessage } from '@/components/timetableGenerator/service'
import PrintMenu from '@/components/schedulePlanner/PrintMenu'
import { optionHeading, toScheduleSession } from '@/lib/plannerResults'
import type { FlowOption } from '@/lib/timetable/flow'
import type { TimetableSession } from '@/lib/timetable/types'
import { saveSchedule } from '@/services/schedulePlannerService'
import type { ClassGroup, PlannerTeacher } from '@/services/types/schedulePlanner'

interface Saved {
  scheduleId: string
  /** The lessons as they were saved: a swap after that makes Save show again. */
  sessions: TimetableSession[]
}

interface Props {
  option: FlowOption
  sessions: TimetableSession[]
  onOpenInPlanner: (option: FlowOption, sessions: TimetableSession[]) => void
  /** A swap is being checked (or a build is running): a swap about to be refused can't be saved or handed on. */
  busy?: boolean
  teachers?: PlannerTeacher[]
  classGroups?: ClassGroup[]
}

export default function DescribeResultActions({ option, sessions, onOpenInPlanner, busy = false, teachers, classGroups }: Props) {
  const [saved, setSaved] = useState<Record<number, Saved>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mine = saved[option.index]
  const current = mine && mine.sessions === sessions ? mine : null

  const save = async () => {
    if (saving || busy) return
    setSaving(true)
    setError(null)
    try {
      const day = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
      const res = await saveSchedule({ name: `${optionHeading(option.index, option.title)} (${day})`, sessions: sessions.map(toScheduleSession) })
      setSaved((s) => ({ ...s, [option.index]: { scheduleId: res.data.scheduleId, sessions } }))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {current ? (
        <>
          <PrintMenu scheduleId={current.scheduleId} teachers={teachers} classGroups={classGroups} />
          <Link href={`/admin-panel/schedule-planner/${current.scheduleId}`} className={BTN_SECONDARY}>
            Open the draft
          </Link>
        </>
      ) : (
        <button type="button" onClick={() => void save()} disabled={saving || busy} className={BTN_SECONDARY}>
          {saving ? 'Saving…' : 'Save as a draft'}
        </button>
      )}
      <button type="button" onClick={() => onOpenInPlanner(option, sessions)} disabled={busy} className={BTN_OUTLINE}>
        Open in Schedule Planner
      </button>
      {error && <span role="alert" className="text-sm text-rose-700">{error}</span>}
    </>
  )
}
