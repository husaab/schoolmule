'use client'

// Schedule workspace: generate candidates, browse them, pin sessions,
// regenerate around the pins, save as draft, publish, export PDF.
// scheduleId === 'new' starts a fresh generate session.

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import { useUserStore } from '@/store/useUserStore'
import { can } from '@/lib/permissions'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useRememberedHref } from '@/hooks/useFilterParams'
import { useSchedulePlannerStore, sessionKey } from '@/store/useSchedulePlannerStore'
import {
  getPlannerConfig,
  getSchedule,
  generateSchedules,
  saveSchedule,
  updateSchedule,
  publishSchedule,
} from '@/services/schedulePlannerService'
import type {
  GenerateExplanation,
  PlannerConfig,
  ScheduleSession,
} from '@/services/types/schedulePlanner'
import { appSetup, applySetup } from '@/services/timetableService'
import { keptAccountsNote } from '@/lib/timetable/applyNotes'
import WeeklyGrid, { type GridSession } from '@/components/schedulePlanner/WeeklyGrid'
import GenerateFailurePanel, { type GenerateFailure } from '@/components/schedulePlanner/GenerateFailurePanel'
import { setupFrom } from '@/components/schedulePlanner/plannerFlowService'
import { usePlannerSwap } from '@/components/schedulePlanner/usePlannerSwap'
import { errorMessage } from '@/components/timetableGenerator/service'
import { RESULT } from '@/components/timetableGenerator/copy'
import { missedLines, optionHeading, planFix, preferencesLine } from '@/lib/plannerResults'
import { toneStyle } from '@/lib/timetable/swapUi'
import PrintMenu from '@/components/schedulePlanner/PrintMenu'
import SessionEditorModal, {
  type SessionDraft,
} from '@/components/schedulePlanner/SessionEditorModal'
import { findConflicts } from '@/components/schedulePlanner/conflicts'
import { dayLabel } from '@/components/schedulePlanner/timeUtils'
import { withBellTimes } from '@/lib/bellTimes'
import { breaksForColumn, groupIdsOf } from '@/lib/scheduleBreaks'
import {
  ArrowPathIcon,
  ArrowsRightLeftIcon,
  ArrowUturnLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  MapPinIcon,
  PencilSquareIcon,
  PlusIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline'
import PageHeader, { PAGE_BODY } from '@/components/shell/PageHeader'
import HeaderBack from '@/components/shell/HeaderBack'

const ScheduleWorkspacePage = () => {
  const params = useParams<{ scheduleId: string }>()
  const scheduleId = params.scheduleId
  const isNew = scheduleId === 'new'
  const router = useRouter()
  const plannerHref = useRememberedHref('/admin-panel/schedule-planner')
  const user = useUserStore((state) => state.user)
  const hasHydrated = useUserStore((state) => state.hasHydrated)
  const showNotification = useNotificationStore((s) => s.showNotification)

  const {
    candidates,
    meta,
    activeCandidateIndex,
    workingSessions,
    pinnedKeys,
    viewMode,
    selectedClassGroupId,
    setCandidates,
    selectCandidate,
    loadSessions,
    togglePin,
    setViewMode,
    setSelectedClassGroupId,
    addSession,
    updateSession,
    removeSession,
    dirty,
    setDirty,
    reset,
  } = useSchedulePlannerStore()

  const [config, setConfig] = useState<PlannerConfig | null>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [numCandidates, setNumCandidates] = useState(20)
  // The last generate that didn't work, in plain words (Nothing fits, busy, an error).
  const [failure, setFailure] = useState<GenerateFailure | null>(null)
  const [busyFix, setBusyFix] = useState<string | null>(null)
  const [fixError, setFixError] = useState<string | null>(null)
  // The failure whose fix was saved: its fixes are about a setup that is gone, so none applies again.
  const [fixUsedFor, setFixUsedFor] = useState<GenerateFailure | null>(null)
  const [scheduleName, setScheduleName] = useState('')
  const [currentScheduleId, setCurrentScheduleId] = useState<string | null>(isNew ? null : scheduleId)
  const [scheduleStatus, setScheduleStatus] = useState<'draft' | 'published' | null>(null)
  const [showPublishConfirm, setShowPublishConfirm] = useState(false)
  // A copy made with new times carries its own breaks and school hours.
  const [hasOwnBellTimes, setHasOwnBellTimes] = useState(false)
  const [saving, setSaving] = useState(false)

  // Manual builder: hand-place sessions instead of (or on top of) generating.
  const [manualMode, setManualMode] = useState(false)
  const [editorSeed, setEditorSeed] = useState<{
    classGroupId: string | null
    day: number
    startMin: number
  } | null>(null)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)

  // Swapping two lessons, each swap checked by the planner. Off while editing by hand.
  const [swapMode, setSwapMode] = useState(false)
  const swapper = usePlannerSwap(swapMode)

  // Load config + (existing draft or clean slate)
  useEffect(() => {
    if (!hasHydrated) return
    // The planner needs `scheduling` (AuthGuard already enforces it; this
    // also stops the requests below for a session that just lost it).
    if (!can(user, 'scheduling')) {
      router.replace('/dashboard')
      return
    }
    const load = async () => {
      try {
        const configRes = await getPlannerConfig()
        let nextConfig = configRes.status === 'success' ? configRes.data : null
        if (!isNew) {
          const scheduleRes = await getSchedule(scheduleId)
          if (scheduleRes.status === 'success') {
            loadSessions(scheduleRes.data.sessions)
            setScheduleName(scheduleRes.data.name)
            setScheduleStatus(scheduleRes.data.status)
            // Show the breaks and hours this schedule was made for, not the year's live ones.
            const own = scheduleRes.data.bellTimes
            setHasOwnBellTimes(!!own)
            if (nextConfig) nextConfig = withBellTimes(nextConfig, own)
          }
        } else {
          // "Open in Schedule Planner" on the describe page hands its options over in the store.
          const fromDescribe = new URLSearchParams(window.location.search).get('from') === 'describe'
          if (!fromDescribe || useSchedulePlannerStore.getState().candidates.length === 0) reset()
          setScheduleName('')
        }
        if (nextConfig) setConfig(nextConfig)
      } catch (err) {
        console.error('Error loading workspace:', err)
        showNotification('Error loading schedule workspace', 'error')
      } finally {
        setLoading(false)
      }
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated, user, scheduleId]) // scheduleId pins its year; don't reload on header year switch (would wipe unsaved workspace state)

  // Grid frame from config
  const days = useMemo(() => {
    if (!config) return [1, 2, 3, 4, 5]
    const templateDays = config.dayTemplates
      .filter((d) => d.fillableRanges.length > 0)
      .map((d) => d.dayOfWeek)
    if (templateDays.length > 0) return templateDays.sort((a, b) => a - b)
    return [...new Set(workingSessions.map((s) => s.day))].sort((a, b) => a - b)
  }, [config, workingSessions])

  const [rangeStartMin, rangeEndMin] = useMemo(() => {
    const ranges = config?.dayTemplates.flatMap((d) => d.fillableRanges) ?? []
    if (ranges.length > 0) {
      return [Math.min(...ranges.map((r) => r.startMin)), Math.max(...ranges.map((r) => r.endMin))]
    }
    if (workingSessions.length > 0) {
      return [
        Math.min(...workingSessions.map((s) => s.startMin)),
        Math.max(...workingSessions.map((s) => s.endMin)),
      ]
    }
    return [480, 930]
  }, [config, workingSessions])

  const fillableRangesByDay = useMemo(() => {
    const map: Record<number, { startMin: number; endMin: number }[]> = {}
    for (const d of config?.dayTemplates ?? []) map[d.dayOfWeek] = d.fillableRanges
    return map
  }, [config])

  const teacherName = useCallback(
    (id: string) => config?.teachers.find((t) => t.plannerTeacherId === id)?.displayName || '?',
    [config]
  )
  const roomName = useCallback(
    (id?: string | null) => (id ? config?.rooms.find((r) => r.roomId === id)?.name || null : null),
    [config]
  )
  const groupName = useCallback(
    (id: string) => config?.classGroups.find((g) => g.classGroupId === id)?.name || '?',
    [config]
  )

  // Which entity is displayed — chips follow the configured class-group order
  // (sort_order, then name), not session-appearance order.
  const classGroupIds = useMemo(() => {
    const present = new Set(workingSessions.map((s) => s.classGroupId))
    const configOrder = (config?.classGroups ?? []).map((g) => g.classGroupId).filter((id) => present.has(id))
    const unknown = [...present].filter((id) => !configOrder.includes(id))
    return [...configOrder, ...unknown]
  }, [workingSessions, config])
  const teacherIds = useMemo(
    () =>
      [...new Set(workingSessions.map((s) => s.teacherId))].sort((a, b) =>
        teacherName(a).localeCompare(teacherName(b))
      ),
    [workingSessions, teacherName]
  )
  const activeGroupId = selectedClassGroupId && classGroupIds.includes(selectedClassGroupId)
    ? selectedClassGroupId
    : classGroupIds[0] ?? null
  const [selectedTeacher, setSelectedTeacher] = useState<string | null>(null)
  const activeTeacherId = selectedTeacher && teacherIds.includes(selectedTeacher)
    ? selectedTeacher
    : teacherIds[0] ?? null
  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const activeDay = selectedDay && days.includes(selectedDay) ? selectedDay : days[0] ?? 1

  const toGridSession = useCallback(
    (s: ScheduleSession, subtitle: string): GridSession => ({
      id: sessionKey(s),
      day: s.day,
      startMin: s.startMin,
      endMin: s.endMin,
      title: s.courseName,
      subtitle,
      roomName: roomName(s.roomId),
      pinned: pinnedKeys.has(sessionKey(s)),
    }),
    [roomName, pinnedKeys]
  )

  const visibleSessions: GridSession[] = useMemo(() => {
    if (viewMode === 'day') return []
    const filtered =
      viewMode === 'classGroup'
        ? workingSessions.filter((s) => s.classGroupId === activeGroupId)
        : workingSessions.filter((s) => s.teacherId === activeTeacherId)
    return filtered.map((s) =>
      toGridSession(s, viewMode === 'classGroup' ? teacherName(s.teacherId) : groupName(s.classGroupId))
    )
  }, [workingSessions, viewMode, activeGroupId, activeTeacherId, teacherName, groupName, toGridSession])

  // A class's own breaks; for a teacher, each day the breaks of the classes
  // they teach that day. Same-time breaks become one strip, and one only some
  // of those classes take is faint: the teacher may be teaching through it.
  const breakGroupName = useCallback(
    (id: string) => config?.classGroups.find((g) => g.classGroupId === id)?.name,
    [config]
  )
  const gridFixedBlocks = useMemo(() => {
    const blocks = config?.fixedBlocks ?? []
    const teacherSessions =
      viewMode === 'teacher' ? workingSessions.filter((s) => s.teacherId === activeTeacherId) : []
    return [...new Set(blocks.map((b) => b.dayOfWeek))].flatMap((day) => {
      const groups =
        viewMode === 'classGroup'
          ? activeGroupId
            ? [activeGroupId]
            : []
          : groupIdsOf(teacherSessions.filter((s) => s.day === day))
      return breaksForColumn(blocks, day, groups, breakGroupName).map((b) => ({ ...b, day }))
    })
  }, [config, viewMode, activeGroupId, activeTeacherId, workingSessions, breakGroupName])

  // "By day" master view: one column per class group for the selected day,
  // each with its own breaks and shading.
  const dayColumns = useMemo(() => {
    if (viewMode !== 'day') return []
    const dayFillable = fillableRangesByDay[activeDay]
    return classGroupIds.map((groupId) => ({
      key: groupId,
      label: groupName(groupId),
      sessions: workingSessions
        .filter((s) => s.classGroupId === groupId && s.day === activeDay)
        .map((s) => toGridSession(s, teacherName(s.teacherId))),
      fixedBlocks: breaksForColumn(config?.fixedBlocks ?? [], activeDay, [groupId], breakGroupName).map((b) => ({
        ...b,
        day: activeDay,
      })),
      fillableRanges: dayFillable,
    }))
  }, [viewMode, activeDay, classGroupIds, workingSessions, config, fillableRangesByDay, groupName, teacherName, toGridSession, breakGroupName])

  // ─── Manual builder handlers ──────────────────────────────────────────
  // Column keys are days in the by-class/by-teacher views and class groups in
  // the by-day view, so every handler resolves them against the active view.

  const conflicts = useMemo(
    () =>
      manualMode
        ? findConflicts(workingSessions, { teacher: teacherName, group: groupName, room: roomName })
        : null,
    [manualMode, workingSessions, teacherName, groupName, roomName]
  )

  const editingSession = useMemo(
    () => workingSessions.find((s) => sessionKey(s) === editingKey) ?? null,
    [workingSessions, editingKey]
  )

  const handleSlotClick = (columnKey: string, startMin: number) => {
    setEditingKey(null)
    setEditorSeed(
      viewMode === 'day'
        ? { classGroupId: columnKey, day: activeDay, startMin }
        : {
            classGroupId: viewMode === 'classGroup' ? activeGroupId : null,
            day: parseInt(columnKey, 10),
            startMin,
          }
    )
    setEditorOpen(true)
  }

  /** Opens the editor without a clicked slot — seeds the current view's
   *  class group, the first day, and the start of the school day. */
  const handleAddSession = () => {
    setEditingKey(null)
    setEditorSeed({
      classGroupId: viewMode === 'day' ? activeGroupId : viewMode === 'classGroup' ? activeGroupId : null,
      day: viewMode === 'day' ? activeDay : days[0] ?? 1,
      startMin: rangeStartMin,
    })
    setEditorOpen(true)
  }

  const handleSessionMove = (id: string, columnKey: string, startMin: number) => {
    const session = workingSessions.find((s) => sessionKey(s) === id)
    if (!session) return
    const duration = session.endMin - session.startMin
    // In the by-day view the columns are class groups; moving a session into
    // another group's column would orphan it from its course, so only the
    // time changes there.
    const day = viewMode === 'day' ? session.day : parseInt(columnKey, 10)
    updateSession(id, { day, startMin, endMin: startMin + duration })
  }

  const handleSessionResize = (id: string, endMin: number) => updateSession(id, { endMin })

  const handleEditorSave = (draft: SessionDraft) => {
    if (editingKey) updateSession(editingKey, draft)
    else addSession({ ...draft, pinned: false })
    setEditorOpen(false)
    setEditingKey(null)
  }

  const handleEditorDelete = () => {
    if (editingKey) removeSession(editingKey)
    setEditorOpen(false)
    setEditingKey(null)
  }

  const handleGenerate = async (opts?: { baseScheduleId?: string }) => {
    // The solver works from the school's live breaks and hours, not this copy's own.
    if (hasOwnBellTimes) {
      showNotification(
        'This copy has its own bell times, but generating uses the school’s current ones. Publish it first, or edit it by hand.',
        'error'
      )
      return
    }
    const baseScheduleId = opts?.baseScheduleId
    setGenerating(true)
    setFailure(null)
    setFixError(null)
    swapper.forget()
    try {
      const pinnedSessions = workingSessions
        .filter((s) => pinnedKeys.has(sessionKey(s)))
        .map((s) => ({
          courseId: s.courseId,
          sessionIndex: s.sessionIndex,
          day: s.day,
          startMin: s.startMin,
          teacherId: s.teacherId,
          roomId: s.roomId,
        }))
      // No timeBudgetMs: the backend owns the search budget now (CP-SAT service
      // with a SOLVER_MIN_BUDGET_MS floor) — a client-side dropdown was
      // misleading since the deployment floor overrides short requests anyway.
      const outcome = await generateSchedules({
        numCandidates,
        pinnedSessions,
        ...(baseScheduleId ? { baseScheduleId } : {}),
      })
      if (outcome.ok) {
        setCandidates(outcome.result.candidates, outcome.result.meta)
        const tight = outcome.result.meta.warnings.find((w) => w.code === 'SCHEDULE_SPACE_TIGHT')
        const noun = baseScheduleId ? 'variation' : 'schedule'
        showNotification(
          `Generated ${outcome.result.meta.returned} ${noun}${outcome.result.meta.returned === 1 ? '' : 's'}` +
            (tight ? ' — constraints are tight, few variations exist' : ''),
          'success'
        )
      } else {
        setFailure(outcome)
        showNotification(outcome.message, 'error')
      }
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Error generating schedules', 'error')
    } finally {
      setGenerating(false)
    }
  }

  // "Use this fix": the fix is a change to the setup the explanation was worked out against
  // (explanation.base). It is moved onto the planner's setup as it is now (GET /setup), saved
  // (POST /apply-setup), and then the timetable is generated again. Once saved, that failure's fixes
  // can't be used again: a second press would apply the same change twice.
  const handleUseFix = async (fix: GenerateExplanation['fixes'][number]) => {
    const explained = failure
    if (!explained || busyFix || generating || swapper.checking || fixUsedFor === explained) return
    setBusyFix(fix.id)
    setFixError(null)
    try {
      const current = setupFrom(await appSetup())
      if (!current) throw new Error('no setup')
      const next = planFix(fix.patch, explained.explanation?.base, current)
      if (!next) {
        setFixError('This fix no longer fits your planner. Generate again to get new fixes.')
        return
      }
      const applied = await applySetup(next)
      setFixUsedFor(explained)
      const keptNote = keptAccountsNote(applied.keptByAccount)
      showNotification(keptNote ? `Used the fix: ${fix.title}. ${keptNote}` : `Used the fix: ${fix.title}`, 'success', keptNote ? 8000 : undefined)
      const configRes = await getPlannerConfig()
      if (configRes.status === 'success') setConfig(configRes.data)
      await handleGenerate()
    } catch (err) {
      setFixError(errorMessage(err))
    } finally {
      setBusyFix(null)
    }
  }

  const sessionsWithPinFlags = (): ScheduleSession[] =>
    workingSessions.map((s) => ({ ...s, pinned: pinnedKeys.has(sessionKey(s)) }))

  const handleSave = async () => {
    if (workingSessions.length === 0) {
      showNotification('Nothing to save yet — generate a schedule first', 'error')
      return
    }
    let name = scheduleName
    if (!name) {
      const entered = prompt('Name this schedule (e.g. "Fall 2026 v1"):')
      if (!entered?.trim()) return
      name = entered.trim()
      setScheduleName(name)
    }
    setSaving(true)
    try {
      if (currentScheduleId) {
        await updateSchedule(currentScheduleId, { name, sessions: sessionsWithPinFlags() })
        setDirty(false)
        showNotification('Schedule saved', 'success')
      } else {
        const res = await saveSchedule({ name, sessions: sessionsWithPinFlags() })
        if (res.status === 'success') {
          setCurrentScheduleId(res.data.scheduleId)
          setScheduleStatus(res.data.status)
          setDirty(false)
          showNotification('Schedule saved', 'success')
          router.replace(`/admin-panel/schedule-planner/${res.data.scheduleId}`)
        }
      }
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Error saving schedule', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handlePublish = async () => {
    if (!currentScheduleId) {
      showNotification('Save the schedule before publishing', 'error')
      return
    }
    try {
      const res = await publishSchedule(currentScheduleId)
      if (res.status === 'success') {
        setScheduleStatus('published')
        setHasOwnBellTimes(false)
        showNotification('Schedule published — teachers and the public link now see it', 'success')
      }
    } catch (err) {
      showNotification(err instanceof Error ? err.message : 'Error publishing schedule', 'error')
    } finally {
      setShowPublishConfirm(false)
    }
  }

  // Arriving via "Build manually" in the Schedules tab (?manual=1): open the
  // empty grid straight into hand-editing rather than the Generate prompt.
  useEffect(() => {
    if (loading) return
    if (new URLSearchParams(window.location.search).get('manual') === '1') setManualMode(true)
  }, [loading])

  // Arriving via "Generate variations" in the Schedules tab (?variations=1):
  // run one variations pass automatically once the schedule has loaded.
  // window.location is read directly (not useSearchParams) to avoid the
  // Suspense-boundary requirement on this fully-client page.
  const autoVariationsRan = useRef(false)
  useEffect(() => {
    if (loading || isNew || !currentScheduleId || autoVariationsRan.current) return
    if (new URLSearchParams(window.location.search).get('variations') !== '1') return
    autoVariationsRan.current = true
    router.replace(`/admin-panel/schedule-planner/${currentScheduleId}`)
    handleGenerate({ baseScheduleId: currentScheduleId })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, isNew, currentScheduleId])

  // Warn on tab close / refresh while generated or edited work is unsaved.
  // (Browsers show their own generic "leave site?" dialog.)
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  const confirmLeave = () =>
    !dirty ||
    confirm(
      "This schedule isn't saved as a draft — if you leave now, it will be lost. Leave without saving?"
    )

  const pinCount = pinnedKeys.size

  // Manual mode swaps pinning for editing on the shared grid; outside it the
  // grid keeps its original read-only-plus-pinning behaviour.
  const gridEditingProps = swapMode && !manualMode
    ? {
        onSessionClick: swapper.pick,
        selectedIds: new Set(swapper.selected ? [swapper.selected] : []),
        clickHint: swapper.selected ? 'click to swap with the picked lesson' : 'click to pick it for a swap',
      }
    : manualMode
    ? {
        onSlotClick: handleSlotClick,
        onSessionClick: (id: string) => {
          setEditorSeed(null)
          setEditingKey(id)
          setEditorOpen(true)
        },
        onSessionMove: handleSessionMove,
        onSessionResize: handleSessionResize,
        snapMinutes: config?.settings.snapMinutes || 5,
        conflictIds: new Set(conflicts?.byKey.keys() ?? []),
      }
    : { onTogglePin: togglePin }

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top bg-white min-h-screen text-black">
        <PageHeader
          title={scheduleName || 'New schedule'}
          meta={scheduleStatus === 'published' ? <span className="font-medium text-emerald-700">Published</span> : undefined}
          back={(
            <HeaderBack onClick={() => { if (confirmLeave()) router.push(plannerHref) }}>Schedule Planner</HeaderBack>
          )}
        />
        <div className={PAGE_BODY}>

          {loading ? (
            <p className="text-gray-500">Loading…</p>
          ) : (
            <>
              {/* Toolbar */}
              <div className="flex flex-wrap items-center gap-2 mb-4 bg-gray-50 border border-gray-200 rounded-lg p-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs text-gray-600" title="The solver returns as many sufficiently different schedules as exist, up to this many">
                    Up to
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={numCandidates}
                    onChange={(e) =>
                      setNumCandidates(Math.min(50, Math.max(1, parseInt(e.target.value, 10) || 1)))
                    }
                    className="w-16 border border-gray-300 rounded px-2 py-1 text-sm"
                  />
                  <span className="text-xs text-gray-600">options</span>
                </div>
                <button
                  onClick={() => handleGenerate()}
                  disabled={generating || swapper.checking || !!busyFix}
                  className="flex items-center gap-1.5 px-4 py-1.5 bg-accent text-white text-sm font-medium rounded-lg hover:bg-accent-strong transition disabled:opacity-50 cursor-pointer"
                >
                  {generating ? (
                    <>
                      <ArrowPathIcon className="h-4 w-4 animate-spin" /> Generating…
                    </>
                  ) : candidates.length > 0 || workingSessions.length > 0 ? (
                    <>
                      <ArrowPathIcon className="h-4 w-4" /> Regenerate
                      {pinCount > 0 ? ` (keeping ${pinCount} pinned)` : ''}
                    </>
                  ) : (
                    <>
                      <SparklesIcon className="h-4 w-4" /> Generate
                    </>
                  )}
                </button>
                {currentScheduleId && workingSessions.length > 0 && (
                  <button
                    onClick={() => handleGenerate({ baseScheduleId: currentScheduleId })}
                    disabled={generating}
                    title="Fast: seeds the search from this saved schedule and returns distinct alternatives"
                    className="flex items-center gap-1.5 px-4 py-1.5 border border-cyan-600 text-cyan-700 text-sm font-medium rounded-lg hover:bg-cyan-50 transition disabled:opacity-50 cursor-pointer"
                  >
                    <SparklesIcon className="h-4 w-4" /> Variations
                  </button>
                )}

                <button
                  onClick={() => {
                    swapper.forget()
                    setSwapMode(false)
                    setManualMode((on) => !on)
                  }}
                  disabled={swapper.checking}
                  title="Place, move and resize sessions by hand instead of generating them"
                  className={`flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-lg border transition cursor-pointer ${
                    manualMode
                      ? 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600'
                      : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <PencilSquareIcon className="h-4 w-4" />
                  {manualMode ? 'Editing by hand' : 'Build manually'}
                </button>

                {workingSessions.length > 0 && (
                  <button
                    onClick={() => {
                      if (swapMode) swapper.forget()
                      setManualMode(false)
                      setSwapMode(!swapMode)
                    }}
                    disabled={swapper.checking || hasOwnBellTimes}
                    aria-pressed={swapMode}
                    title={
                      hasOwnBellTimes
                        ? 'This copy has its own bell times, so a swap can’t be checked against them. Edit it by hand instead.'
                        : 'Click one lesson, then another, to swap them. Each swap is checked against your rules.'
                    }
                    className={`flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-lg border transition cursor-pointer disabled:opacity-50 ${
                      swapMode
                        ? 'bg-accent text-white border-accent hover:bg-accent-strong'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <ArrowsRightLeftIcon className="h-4 w-4" />
                    {swapMode ? 'Swapping lessons' : 'Swap lessons'}
                  </button>
                )}

                {manualMode && (
                  <button
                    onClick={handleAddSession}
                    className="flex items-center gap-1.5 px-4 py-1.5 bg-accent text-white text-sm font-medium rounded-lg hover:bg-accent-strong transition cursor-pointer"
                  >
                    <PlusIcon className="h-4 w-4" /> Add session
                  </button>
                )}

                <div className="flex-1" />

                <div className="flex rounded-lg border border-gray-300 overflow-hidden text-sm">
                  <button
                    onClick={() => setViewMode('classGroup')}
                    className={`px-3 py-1.5 cursor-pointer ${viewMode === 'classGroup' ? 'bg-accent text-white' : 'bg-white text-gray-600'}`}
                  >
                    By class
                  </button>
                  <button
                    onClick={() => setViewMode('teacher')}
                    className={`px-3 py-1.5 cursor-pointer ${viewMode === 'teacher' ? 'bg-accent text-white' : 'bg-white text-gray-600'}`}
                  >
                    By teacher
                  </button>
                  <button
                    onClick={() => setViewMode('day')}
                    className={`px-3 py-1.5 cursor-pointer ${viewMode === 'day' ? 'bg-accent text-white' : 'bg-white text-gray-600'}`}
                  >
                    By day
                  </button>
                </div>

                <button
                  onClick={handleSave}
                  disabled={saving || swapper.checking || workingSessions.length === 0}
                  className="px-4 py-1.5 border border-cyan-600 text-cyan-700 text-sm font-medium rounded-lg hover:bg-cyan-50 transition disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving…' : 'Save draft'}
                </button>
                <button
                  onClick={() => setShowPublishConfirm(true)}
                  disabled={!currentScheduleId || scheduleStatus === 'published'}
                  className="px-4 py-1.5 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition disabled:opacity-40 cursor-pointer"
                >
                  {scheduleStatus === 'published' ? 'Published' : 'Publish'}
                </button>
                {currentScheduleId && (
                  <PrintMenu scheduleId={currentScheduleId} teachers={config?.teachers} classGroups={config?.classGroups} />
                )}
              </div>

              {/* A generate that didn't work: why, and how to fix it */}
              {failure && (
                <GenerateFailurePanel
                  failure={failure}
                  onTryAgain={() => handleGenerate()}
                  onUseFix={(fix) => void handleUseFix(fix)}
                  // A swap waiting for its check too: Try again forgets the swap list, which would keep a
                  // swap that was never checked.
                  busy={generating || swapper.checking || !!busyFix}
                  busyFix={busyFix}
                  fixError={fixError}
                  used={fixUsedFor === failure}
                />
              )}

              {/* Swapping lessons: what the last swap did, and Undo */}
              {swapMode && !manualMode && (
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <div
                    aria-live="polite"
                    className={`flex min-h-10 flex-1 items-center rounded-[10px] px-3 text-sm font-medium ${toneStyle(swapper.line?.tone ?? 'info')}`}
                  >
                    {swapper.line?.text ?? 'Click a lesson, then the one to swap it with. Each swap is checked against your rules.'}
                    {!swapper.line && <span className="sr-only"> {RESULT.keys}</span>}
                  </div>
                  {swapper.canUndo && (
                    <button
                      type="button"
                      onClick={swapper.undo}
                      disabled={swapper.checking}
                      className="flex min-h-10 items-center gap-1.5 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-700 transition hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
                    >
                      <ArrowUturnLeftIcon className="h-4 w-4" /> Undo swap
                    </button>
                  )}
                </div>
              )}

              {/* Manual editing hint + conflicts */}
              {manualMode && (
                <div className="mb-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    <PencilSquareIcon className="h-4 w-4 shrink-0" />
                    <span>
                      Add a session with the button above, or click empty time on the grid. Click a
                      session to edit it, drag to move, or drag its bottom edge to change the end time.
                    </span>
                  </div>
                  {conflicts && conflicts.count > 0 && (
                    <div className="border border-red-200 bg-red-50 rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
                        <ExclamationTriangleIcon className="h-4 w-4" />
                        {conflicts.count} session{conflicts.count === 1 ? '' : 's'} in conflict
                      </div>
                      <ul className="list-disc ml-6 mt-1 text-xs text-red-700 space-y-0.5">
                        {[...new Set([...conflicts.byKey.values()].flat())].map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Candidate pager */}
              {candidates.length > 0 && (
                <div className="flex items-center gap-3 mb-3">
                  <button
                    onClick={() => {
                      swapper.forget()
                      selectCandidate(activeCandidateIndex - 1)
                    }}
                    disabled={activeCandidateIndex === 0 || swapper.checking}
                    aria-label="Previous option"
                    className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeftIcon className="h-5 w-5" />
                  </button>
                  <span className="text-sm font-medium">
                    {optionHeading(activeCandidateIndex, candidates[activeCandidateIndex]?.title, candidates.length)}
                  </span>
                  <button
                    onClick={() => {
                      swapper.forget()
                      selectCandidate(activeCandidateIndex + 1)
                    }}
                    disabled={activeCandidateIndex >= candidates.length - 1 || swapper.checking}
                    aria-label="Next option"
                    className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRightIcon className="h-5 w-5" />
                  </button>
                  {meta && (
                    <span className="text-xs text-gray-400">
                      generated in {(meta.elapsedMs / 1000).toFixed(1)}s
                    </span>
                  )}
                  {!swapMode && !manualMode && (
                    <span className="flex items-center gap-1 text-xs text-gray-500 ml-auto">
                      <MapPinIcon className="h-3.5 w-3.5" />
                      Click a session to pin it, then regenerate to explore around your pins.
                    </span>
                  )}
                </div>
              )}

              {/* How many of the Prefer rules this option keeps, and which it missed */}
              {candidates.length > 0 && preferencesLine(candidates[activeCandidateIndex]?.metrics?.preferences) && (
                <div className="mb-3 text-sm text-gray-700">
                  <p className="font-medium">{preferencesLine(candidates[activeCandidateIndex]?.metrics?.preferences)}</p>
                  {missedLines(candidates[activeCandidateIndex]?.metrics?.preferences).length > 0 && (
                    <ul className="mt-1 ml-5 list-disc space-y-0.5 text-gray-600">
                      {missedLines(candidates[activeCandidateIndex]?.metrics?.preferences).map((line, i) => (
                        <li key={i}>Missed: {line}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Entity selector */}
              {workingSessions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {viewMode === 'classGroup' &&
                    classGroupIds.map((id) => (
                      <button
                        key={id}
                        onClick={() => setSelectedClassGroupId(id)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                          id === activeGroupId
                            ? 'bg-accent text-white border-cyan-600'
                            : 'bg-white text-gray-600 border-gray-300 hover:border-cyan-400'
                        }`}
                      >
                        {groupName(id)}
                      </button>
                    ))}
                  {viewMode === 'teacher' &&
                    teacherIds.map((id) => (
                      <button
                        key={id}
                        onClick={() => setSelectedTeacher(id)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                          id === activeTeacherId
                            ? 'bg-accent text-white border-cyan-600'
                            : 'bg-white text-gray-600 border-gray-300 hover:border-cyan-400'
                        }`}
                      >
                        {teacherName(id)}
                      </button>
                    ))}
                  {viewMode === 'day' &&
                    days.map((day) => (
                      <button
                        key={day}
                        onClick={() => setSelectedDay(day)}
                        className={`px-3 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                          day === activeDay
                            ? 'bg-accent text-white border-cyan-600'
                            : 'bg-white text-gray-600 border-gray-300 hover:border-cyan-400'
                        }`}
                      >
                        {dayLabel(day)}
                      </button>
                    ))}
                </div>
              )}

              {/* Grid */}
              {workingSessions.length > 0 || manualMode ? (
                <div className="border border-gray-200 rounded-lg p-3">
                  {viewMode === 'day' ? (
                    <WeeklyGrid
                      columns={dayColumns}
                      rangeStartMin={rangeStartMin}
                      rangeEndMin={rangeEndMin}
                      {...gridEditingProps}
                    />
                  ) : (
                    <WeeklyGrid
                      sessions={visibleSessions}
                      days={days}
                      rangeStartMin={rangeStartMin}
                      rangeEndMin={rangeEndMin}
                      fixedBlocks={gridFixedBlocks}
                      fillableRangesByDay={fillableRangesByDay}
                      {...gridEditingProps}
                    />
                  )}
                </div>
              ) : (
                !generating &&
                !failure && (
                  <div className="text-center py-16 text-gray-400">
                    <SparklesIcon className="h-10 w-10 mx-auto mb-3" />
                    <p className="text-sm">
                      Hit <span className="font-semibold">Generate</span> to create {numCandidates}{' '}
                      different weekly schedules from your setup.
                    </p>
                    <p className="text-sm mt-2">
                      Already know this year&apos;s timetable?{' '}
                      <button
                        onClick={() => setManualMode(true)}
                        className="font-semibold text-cyan-700 hover:underline cursor-pointer"
                      >
                        Build it manually
                      </button>
                      .
                    </p>
                  </div>
                )
              )}
            </>
          )}
        </div>
      </main>

      {config && (
        <SessionEditorModal
          isOpen={editorOpen}
          config={config}
          days={days}
          session={editingSession}
          seed={editorSeed}
          onSave={handleEditorSave}
          onDelete={editingKey ? handleEditorDelete : undefined}
          onClose={() => {
            setEditorOpen(false)
            setEditingKey(null)
          }}
        />
      )}

      {/* Publish confirm */}
      {showPublishConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md mx-4">
            <h3 className="font-semibold text-lg mb-2">Publish this schedule?</h3>
            <p className="text-sm text-gray-600 mb-4">
              It becomes the school&apos;s live timetable: teachers see it on their dashboard and the
              public share link starts working. Any previously published schedule is demoted to a
              draft.
              {hasOwnBellTimes &&
                ' This schedule has its own bell times, so its breaks and school hours also become the school’s. The schedule it replaces keeps its times for later.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowPublishConfirm(false)}
                className="px-4 py-1.5 text-sm text-gray-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handlePublish}
                className="px-4 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 cursor-pointer"
              >
                Publish
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default ScheduleWorkspacePage
