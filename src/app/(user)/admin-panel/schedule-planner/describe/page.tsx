'use client'

// Describe your school: the timetable generator inside SchoolMule. Paste a paragraph or a file,
// check what was read, then "Make my timetable" updates the planner's teachers, rooms, classes and
// rules to match (POST /schedule-planner/apply-setup) and runs the planner's own generate.
// A planner that already has data opens on Check with it (GET /schedule-planner/setup), a paste
// adds to it, and the first build of a visit asks before replacing anything.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import PageHeader, { PAGE_BODY } from '@/components/shell/PageHeader'
import HeaderBack from '@/components/shell/HeaderBack'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import GeneratorFlow from '@/components/timetableGenerator/GeneratorFlow'
import { errorMessage, serviceFor, type GeneratorService } from '@/components/timetableGenerator/service'
import { TEMPLATE_COPY } from '@/components/timetableGenerator/copy'
import { plannerFlowService, setupFrom } from '@/components/schedulePlanner/plannerFlowService'
import DescribeResultActions from '@/components/schedulePlanner/DescribeResultActions'
import { can } from '@/lib/permissions'
import { candidatesFromOptions, setupHasData } from '@/lib/plannerResults'
import { blankSetup } from '@/lib/timetable/blank'
import type { FlowOption } from '@/lib/timetable/flow'
import type { TimetableSession } from '@/lib/timetable/types'
import { getPlannerConfig } from '@/services/schedulePlannerService'
import { appSetup } from '@/services/timetableService'
import { keptAccountsNote } from '@/lib/timetable/applyNotes'
import { useNotificationStore } from '@/store/useNotificationStore'
import type { GenerateMeta, PlannerConfig } from '@/services/types/schedulePlanner'
import { useSchedulePlannerStore } from '@/store/useSchedulePlannerStore'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { useUserStore } from '@/store/useUserStore'

const WORDS = {
  title: 'Describe your school',
  back: 'Schedule Planner',
  loading: 'Loading your planner…',
  tryAgain: 'Try again',
  confirmTitle: 'Update your planner?',
  confirmBody: "This updates your planner's teachers, rooms, classes and rules to match. Published timetables aren't changed.",
  confirmYes: 'Update and build',
  confirmNo: 'Cancel',
}

export default function DescribeSchoolPage() {
  const router = useRouter()
  const showNotification = useNotificationStore((s) => s.showNotification)
  const user = useUserStore((s) => s.user)
  const hasHydrated = useUserStore((s) => s.hasHydrated)
  const selectedYearId = useSchoolYearStore((s) => s.selectedYearId)
  const allowed = can(user, 'scheduling')

  const [attempt, setAttempt] = useState(0)
  // What the planner's setup said, for this year and this try: where the flow starts, or why it couldn't load.
  const loadKey = `${selectedYearId ?? ''}:${attempt}`
  const [loaded, setLoaded] = useState<{ key: string; start?: 'describe' | 'check'; error?: string } | null>(null)
  const start = loaded?.key === loadKey ? loaded.start ?? null : null
  const loadError = loaded?.key === loadKey ? loaded.error ?? null : null
  // The planner had teachers, classes or rules when the page opened.
  const hadData = useRef(false)
  // "Update and build" was pressed once this visit.
  const confirmed = useRef(false)
  const [asking, setAsking] = useState<((yes: boolean) => void) | null>(null)
  // The planner's own answer to the last build: its meta goes with "Open in Schedule Planner".
  const [lastMeta, setLastMeta] = useState<GenerateMeta | null>(null)
  // For the download menu's per-class and per-teacher pickers.
  const [config, setConfig] = useState<PlannerConfig | null>(null)

  useEffect(() => {
    if (!hasHydrated) return
    if (!allowed) {
      router.replace('/dashboard')
      return
    }
    let live = true
    const gen = useTimetableGeneratorStore.getState()
    gen.reset()
    gen.setMode('app')
    hadData.current = false
    confirmed.current = false
    appSetup()
      .then((raw) => {
        if (!live) return
        const setup = setupFrom(raw)
        // An empty planner's GET /setup may answer the school template's blank week: that isn't data.
        hadData.current = setupHasData(setup, blankSetup('school', TEMPLATE_COPY.school.defaults))
        if (setup && hadData.current) useTimetableGeneratorStore.getState().setSetup(setup)
        setLoaded({ key: loadKey, start: setup && hadData.current ? 'check' : 'describe' })
      })
      .catch((err) => {
        if (live) setLoaded({ key: loadKey, error: errorMessage(err) })
      })
    getPlannerConfig()
      .then((res) => {
        if (live && res.status === 'success') setConfig(res.data)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [hasHydrated, allowed, router, loadKey])

  // A paste on a planner that has data adds to it: the read is sent the setup on screen.
  const service = useMemo<GeneratorService>(() => {
    const base = serviceFor('app')
    return {
      ...base,
      read: (input) => {
        const current = useTimetableGeneratorStore.getState().setup
        return base.read(hadData.current && current && !input.setup ? { ...input, setup: current } : input)
      },
    }
  }, [])

  const flowService = useMemo(
    () =>
      plannerFlowService(
        (result) => {
          setLastMeta(result.meta)
          // The planner's tables changed: the download menu's names follow.
          getPlannerConfig()
            .then((res) => {
              if (res.status === 'success') setConfig(res.data)
            })
            .catch(() => {})
        },
        (kept) => {
          const note = keptAccountsNote(kept)
          if (note) showNotification(note, 'info', 8000)
        },
      ),
    [showNotification],
  )

  const beforeBuild = useCallback((): Promise<boolean> => {
    if (!hadData.current || confirmed.current) return Promise.resolve(true)
    return new Promise<boolean>((resolve) => setAsking(() => resolve))
  }, [])

  const answer = (yes: boolean) => {
    if (yes) confirmed.current = true
    asking?.(yes)
    setAsking(null)
  }

  const openInPlanner = useCallback(
    (option: FlowOption, sessions: TimetableSession[]) => {
      const run = useTimetableGeneratorStore.getState().runs.at(-1)
      if (!run) return
      const candidates = candidatesFromOptions(run.options as FlowOption[], option.index, sessions)
      const meta = lastMeta ?? {
        requested: candidates.length, returned: candidates.length, elapsedMs: 0, timedOut: false, seed: 0, warnings: [],
      }
      const planner = useSchedulePlannerStore.getState()
      planner.setCandidates(candidates, meta)
      planner.selectCandidate(Math.max(0, candidates.findIndex((c) => c.candidateIndex === option.index)))
      router.push('/admin-panel/schedule-planner/new?from=describe')
    },
    [router, lastMeta],
  )

  const resultActions = useCallback(
    (option: FlowOption, sessions: TimetableSession[], busy: boolean) => (
      <DescribeResultActions
        option={option}
        sessions={sessions}
        busy={busy}
        onOpenInPlanner={openInPlanner}
        teachers={config?.teachers}
        classGroups={config?.classGroups}
      />
    ),
    [openInPlanner, config],
  )

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top bg-white min-h-screen text-black">
        <PageHeader title={WORDS.title} back={<HeaderBack href="/admin-panel/schedule-planner">{WORDS.back}</HeaderBack>} />
        <div className={`${PAGE_BODY} max-w-6xl`}>
          {loadError ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <span>{loadError}</span>
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="cursor-pointer font-medium underline">
                {WORDS.tryAgain}
              </button>
            </div>
          ) : start === null ? (
            <p className="text-gray-500">{WORDS.loading}</p>
          ) : (
            <GeneratorFlow
              key={`${loadKey}:${start}`}
              mode="app"
              service={service}
              flowService={flowService}
              initialStep={start}
              initialTemplate="school"
              resultActions={resultActions}
              beforeBuild={beforeBuild}
            />
          )}
        </div>
      </main>

      <Modal isOpen={asking !== null} onClose={() => answer(false)} style="w-full max-w-md">
        <ModalHeader title={WORDS.confirmTitle} />
        <ModalBody>
          <ConfirmBody tone="brand">{WORDS.confirmBody}</ConfirmBody>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={() => answer(false)}>{WORDS.confirmNo}</Button>
          <Button variant="primary" onClick={() => answer(true)}>{WORDS.confirmYes}</Button>
        </ModalFooter>
      </Modal>
    </>
  )
}
