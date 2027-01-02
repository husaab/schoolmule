'use client'
// The whole generator, step by step: Describe, Check, Save (free page, first build only), the
// timetable, Nothing fits and After 3. `mode="public"` is the free page: a workspace token, the
// 3-free counter, "Your timetables" for returning visitors. `mode="app"` is inside SchoolMule: no
// Save, no counter, no After 3, and the in-app calls (pass `flowService` to change how it builds).
//
// A build that is busy, times out or fails stays on the same screen with the backend's words and
// Try again. It says the try didn't count only when the backend said so; after a call that threw,
// the workspace is read again for what is left. Nothing fits never counts.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import HeaderBack from '@/components/shell/HeaderBack'
import {
  failureAfterBuild, fixedSetup, runToKeep, saysNotCounted, schedulesFrom, scheduleFrom, stepAfterBuild, workspaceInfo,
  type BuildOutcome, type Fix, type FlowRun, type NothingFitsFailure, type SavedSchedule,
} from '@/lib/timetable/flow'
import { FREE_RUNS } from '@/lib/timetable/swapUi'
import type { TimetableSetup } from '@/lib/timetable/types'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import AfterFree from './AfterFree'
import { trackTimetable } from './analytics'
import CheckStep from './CheckStep'
import { closestSlot } from './ClosestTimetable'
import { AFTER, BUILDING, HOME, NOTHING_FITS, RESULT, TEMPLATE_COPY, thingOf, type Template, type TemplateCopy } from './copy'
import DescribeStep from './DescribeStep'
import { BTN_LINK, BTN_SECONDARY } from './FlowBar'
import { flowServiceFor, type BuildRequest, type FlowService } from './flowService'
import { adoptSetup, backFromSignIn, reviseHere, undoSetupChange, type FlowScreen } from './flowSteps'
import NothingFits from './NothingFits'
import ResultStep, { type ResultStepProps } from './ResultStep'
import SaveStep from './SaveStep'
import { serviceFor, type GeneratorService, type Outcome } from './service'
import YourTimetables from './YourTimetables'
import { BODY_FONT } from './check/ui'

export type { FlowScreen } from './flowSteps'

export interface GeneratorFlowProps {
  mode: 'public' | 'app'
  /** Read and Change anything (Describe, Check). Defaults to serviceFor(mode). */
  service?: GeneratorService
  /** Build, swaps, files and links (the steps after Check). Defaults to flowServiceFor(mode). */
  flowService?: FlowService
  templateCopy?: Record<Template, TemplateCopy>
  initialTemplate?: Template
  /** Inside SchoolMule: start on Check with the setup already in the store. */
  initialStep?: 'describe' | 'check'
  /** More buttons beside Print on the timetable (in the planner: keep an option as a draft). */
  resultActions?: ResultStepProps['actions']
  /** A build worked. */
  onBuilt?: (run: FlowRun, setup: TimetableSetup) => void
  /**
   * Asked before each build; false stops it. Inside SchoolMule the describe page asks once per
   * visit before a build replaces the planner's setup.
   */
  beforeBuild?: () => Promise<boolean>
}

const noSubscribe = () => () => {}

export default function GeneratorFlow({
  mode, service, flowService, templateCopy = TEMPLATE_COPY, initialTemplate, initialStep = 'describe', resultActions, onBuilt, beforeBuild,
}: GeneratorFlowProps) {
  const isPublic = mode === 'public'
  const gen = useMemo(() => service ?? serviceFor(mode), [service, mode])
  const svc = useMemo(() => flowService ?? flowServiceFor(mode), [flowService, mode])
  const setup = useTimetableGeneratorStore((s) => s.setup)
  const runCount = useTimetableGeneratorStore((s) => s.runs.length)
  const setMode = useTimetableGeneratorStore((s) => s.setMode)

  const [step, setStep] = useState<FlowScreen>(initialStep)
  const stepRef = useRef<FlowScreen>(initialStep)
  const [focusChange, setFocusChange] = useState(false)
  const [returnTo, setReturnTo] = useState<FlowScreen>('check')
  // Where Back on the sign-in screen goes: the step the session ran out on.
  const [signInFrom, setSignInFrom] = useState<FlowScreen>('describe')

  // The free workspace.
  const [signedIn, setSignedIn] = useState(false)
  const [runsLeft, setRunsLeft] = useState<number | undefined>(undefined)
  const [schoolName, setSchoolName] = useState<string | undefined>(undefined)
  const [savedSetup, setSavedSetup] = useState<TimetableSetup | null>(null)
  const [schedules, setSchedules] = useState<SavedSchedule[] | null>(null)
  const [opening, setOpening] = useState<string | null>(null)
  const [homeError, setHomeError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [saveNote, setSaveNote] = useState<string | null>(null)
  // A token in this browser. False on the server, so Describe's sign-in link never mismatches.
  const hasToken = useSyncExternalStore(noSubscribe, () => !!svc.signedIn?.(), () => false)
  // A swap is being checked on the timetable: Try again waits for it.
  const [swapPending, setSwapPending] = useState(false)

  // Builds.
  const [building, setBuilding] = useState(false)
  const buildingRef = useRef(false)
  // What went wrong with the last build, and whether the backend said it didn't count.
  // `paused`: a read-only school (inside SchoolMule). Its words as a plain notice, with no Try again.
  const [problem, setProblem] = useState<{ text: string; notCounted: boolean; paused?: boolean } | null>(null)
  // Undo my change put the setup back here, but saving it (workspace or planner) didn't work.
  // Undo my change wasn't saved: false, or why not when the school is read-only (nothing to try again).
  const [undoNotSaved, setUndoNotSaved] = useState<false | { paused: string | null }>(false)
  const [savingUndo, setSavingUndo] = useState(false)
  // Bumped by each build and each save of an Undo: an older save's answer is about a setup since saved again.
  const undoSaveSeq = useRef(0)
  const lastRequest = useRef<BuildRequest>({})
  const pendingRequest = useRef<BuildRequest | null>(null)
  const [failure, setFailure] = useState<NothingFitsFailure | null>(null)
  const [busyFix, setBusyFix] = useState<string | null>(null)
  const [fixError, setFixError] = useState<string | null>(null)
  const [builtIn, setBuiltIn] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | undefined>(undefined)
  const [afterUsed, setAfterUsed] = useState(true)
  const banner = useRef<HTMLDivElement>(null)

  useEffect(() => setMode(mode), [mode, setMode])

  const go = (next: FlowScreen) => {
    stepRef.current = next
    setStep(next)
    setProblem(null)
    setSwapPending(false)
    if (next !== 'check') setFocusChange(false)
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 })
  }

  /** The workspace's token died (cleared by the service): sign in with the email to go on. */
  const askToSignIn = (note: string | null, request: BuildRequest | null = null) => {
    setSignedIn(false)
    pendingRequest.current = request
    setSaveNote(note)
    if (stepRef.current !== 'signIn') setSignInFrom(stepRef.current)
    go('signIn')
  }

  const loadHome = async () => {
    go('home')
    setSchedules(null)
    setHomeError(null)
    const out = await svc.schedules?.()
    if (!out) return setSchedules([])
    if (!out.ok && out.expired) return askToSignIn(HOME.expired)
    setSchedules(out.ok ? schedulesFrom(out.value) : [])
    if (!out.ok) setHomeError(out.message)
  }

  const takeWorkspace = (raw: unknown) => {
    const info = workspaceInfo(raw)
    setSignedIn(true)
    if (info?.runsLeft !== undefined) setRunsLeft(info.runsLeft)
    if (info?.schoolName) setSchoolName(info.schoolName)
    if (info?.setup) setSavedSetup(info.setup)
  }

  // A returning visitor with a live workspace starts on "Your timetables". The page renders Describe
  // first (so the server's HTML has it), then moves once the workspace answers.
  useEffect(() => {
    if (!isPublic || !svc.signedIn?.() || !svc.workspace) return
    let live = true
    void (async () => {
      const out = await svc.workspace!()
      if (!live) return
      const fresh = stepRef.current === 'describe' && !useTimetableGeneratorStore.getState().readResult
      // The token was there but is dead: a second device signed in (that rotates it) or it ran out.
      // Their timetables are still theirs: sign in with the email to see them.
      if (!out.ok && out.expired) {
        if (fresh) askToSignIn(HOME.expired)
        return
      }
      if (!out.ok) return
      takeWorkspace(out.value)
      if (fresh) void loadHome()
    })()
    return () => {
      live = false
    }
    // Once per visit: the workspace is read again only after a sign-in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPublic, svc])

  useEffect(() => {
    if (problem) banner.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [problem])

  const template = setup?.template ?? initialTemplate ?? 'school'
  const copy = templateCopy[template]
  const thing = thingOf(template)

  const showLimit = () => {
    setRunsLeft(0)
    setAfterUsed(true)
    trackTimetable('tt_limit_reached', template, { timetables: FREE_RUNS })
    go('after')
  }

  const askToSave = (request: BuildRequest, note: string | null) => {
    pendingRequest.current = request
    setSaveNote(note)
    setReturnTo(stepRef.current === 'save' ? 'check' : stepRef.current)
    go('save')
  }

  const finish = (out: BuildOutcome, request: BuildRequest, started: number, changedHere: boolean) => {
    if (out.runsLeft !== undefined) setRunsLeft(out.runsLeft)
    const next = stepAfterBuild(out, mode)
    // Only a timetable that worked becomes a run; a Nothing fits (and its closest week) never does.
    const run = runToKeep(out)
    if (out.ok) {
      if (out.setup) adoptSetup(out.setup, mode)
      const st = useTimetableGeneratorStore.getState()
      if (run) st.addRun(run)
      setBuiltIn((Date.now() - started) / 1000)
      setNotice(request.fixTitle ? RESULT.fixed(request.fixTitle, isPublic) : undefined)
      setFailure(null)
      setSchedules(null)
      trackTimetable('tt_build_ok', template, {
        options: out.run.options.length,
        pins: request.pins?.length ?? 0,
        changed: request.instruction ? 1 : 0,
        fixed: request.fixTitle ? 1 : 0,
        ...(out.runsLeft !== undefined ? { runsLeft: out.runsLeft } : {}),
      })
      if (st.setup) onBuilt?.(out.run, st.setup)
      return go('result')
    }
    if (next === 'save') return askToSignIn(out.message || BUILDING.expired, request)
    if (next === 'after') return showLimit()
    trackTimetable('tt_build_fail', template, {
      [out.reason]: 1,
      fixes: out.explanation?.fixes.length ?? 0,
      ...(out.runsLeft !== undefined ? { runsLeft: out.runsLeft } : {}),
    })
    if (next === 'nothingFits') {
      const taken = out.setup ? adoptSetup(out.setup, mode) : false
      const base = useTimetableGeneratorStore.getState().setup ?? out.setup ?? null
      // A new Nothing fits: its own closest week (free page only), or none.
      setFailure((previous) => failureAfterBuild(previous, out, { mode, instruction: request.instruction, undoable: taken || changedHere, base }))
      return go('nothingFits')
    }
    // Busy, timeout or an error: say so where they are. After Save, that's back where they pressed build.
    if (stepRef.current === 'save') go(returnTo)
    setProblem({ text: out.message, notCounted: saysNotCounted(out, mode), paused: out.paused })
  }

  const runBuild = async (request: BuildRequest = {}) => {
    if (buildingRef.current) return
    const current = useTimetableGeneratorStore.getState().setup
    if (!current) return
    setProblem(null)
    setFixError(null)
    // A build saves the setup on screen first, so an Undo that wasn't saved is saved now.
    undoSaveSeq.current += 1
    setUndoNotSaved(false)
    setSavingUndo(false)
    if (isPublic && !svc.signedIn?.()) return signedIn ? askToSignIn(BUILDING.expired, request) : askToSave(request, null)
    if (isPublic && runsLeft === 0) return showLimit()
    if (beforeBuild) {
      // Held while the question is open, so a second press doesn't ask twice.
      buildingRef.current = true
      const goAhead = await beforeBuild()
      buildingRef.current = false
      if (!goAhead) return
    }
    buildingRef.current = true
    setBuilding(true)
    lastRequest.current = request
    let req = request
    let changedHere = false
    // Inside SchoolMule a change in words is worked out here, then built. (The free page's backend
    // does both in one call.)
    if (!isPublic && request.instruction) {
      const rev = await reviseHere(gen, current, request.instruction)
      if (!rev.ok) {
        buildingRef.current = false
        setBuilding(false)
        return setProblem({ text: rev.message, notCounted: false, paused: rev.paused })
      }
      changedHere = true
      req = { ...request, instruction: undefined }
    }
    lastRequest.current = req
    const started = Date.now()
    const out = await svc.build(useTimetableGeneratorStore.getState().setup ?? current, req)
    buildingRef.current = false
    setBuilding(false)
    finish(out, request, started, changedHere)
  }

  const tryFix = async (fix: Fix) => {
    if (buildingRef.current || !failure?.base) return
    setFixError(null)
    // From the setup Nothing fits explained, so pressing it again (or another fix) never stacks.
    const next = fixedSetup(failure.base, fix)
    if (!next) return setFixError(NOTHING_FITS.fixFailed)
    useTimetableGeneratorStore.getState().setSetup(next)
    setBusyFix(fix.id)
    await runBuild({ fixTitle: fix.title })
    setBusyFix(null)
  }

  /** Waits for a save of the setup Undo brought back, and says so if it didn't work. */
  const keepUndo = async (saving: Promise<Outcome<unknown> | null>) => {
    const seq = ++undoSaveSeq.current
    setSavingUndo(true)
    const out = await saving
    if (seq !== undoSaveSeq.current) return
    setSavingUndo(false)
    setUndoNotSaved(out && !out.ok ? { paused: out.paused ? out.message : null } : false)
  }

  const undoChange = () => {
    // The screen is back at once; the save (workspace or planner) answers after.
    const saving = undoSetupChange(svc)
    setFailure(null)
    go(runCount > 0 ? 'result' : 'check')
    void keepUndo(saving)
  }

  const saveUndoAgain = () => {
    const now = useTimetableGeneratorStore.getState().setup
    if (now && svc.saveSetup && !savingUndo) void keepUndo(svc.saveSetup(now))
  }

  const openSchedule = async (id: string) => {
    if (!svc.schedule) return
    setOpening(id)
    setHomeError(null)
    const out = await svc.schedule(id)
    setOpening(null)
    if (!out.ok && out.expired) return askToSignIn(HOME.expired)
    const saved = out.ok ? scheduleFrom(out.value) : null
    const withSetup = saved?.setup ?? savedSetup
    if (!saved || !withSetup) return setHomeError(out.ok ? HOME.failed : out.message)
    const st = useTimetableGeneratorStore.getState()
    st.reset()
    st.setMode(mode)
    st.setSetup(withSetup)
    st.addRun({ id: saved.runId ?? '', options: [{ index: saved.optionIndex, scheduleId: saved.id, title: saved.title, sessions: saved.sessions }] })
    st.selectOption(saved.optionIndex)
    setBuiltIn(null)
    setNotice(undefined)
    go('result')
  }

  const startOver = (from: TimetableSetup | null) => {
    const st = useTimetableGeneratorStore.getState()
    st.reset()
    st.setMode(mode)
    setFailure(null)
    setFlash(null)
    if (from) {
      st.setSetup(from)
      return go('check')
    }
    go('describe')
  }

  const removeWorkspace = async () => {
    if (!svc.removeWorkspace) return false
    const out = await svc.removeWorkspace()
    if (!out.ok) {
      setHomeError(out.message)
      return false
    }
    setSignedIn(false)
    setRunsLeft(undefined)
    setSchoolName(undefined)
    setSavedSetup(null)
    setSchedules(null)
    startOver(null)
    setFlash(HOME.deleted)
    return true
  }

  const renameOne = async (id: string, title: string): Promise<string | null> => {
    if (!svc.renameSchedule) return HOME.failed
    const out = await svc.renameSchedule(id, title)
    if (!out.ok) {
      if (out.expired) askToSignIn(HOME.expired)
      return out.message
    }
    setSchedules((list) => list?.map((s) => (s.id === id ? { ...s, title } : s)) ?? list)
    return null
  }

  const removeOne = async (id: string): Promise<string | null> => {
    if (!svc.deleteSchedule) return HOME.failed
    const out = await svc.deleteSchedule(id)
    if (!out.ok) {
      if (out.expired) askToSignIn(HOME.expired)
      return out.message
    }
    setSchedules((list) => list?.filter((s) => s.id !== id) ?? list)
    return null
  }

  // The workspace's own template names its list: "Your schedules" for a camp.
  const homeTemplate = savedSetup?.template ?? setup?.template ?? 'school'
  const things = (templateCopy[homeTemplate] ?? TEMPLATE_COPY[homeTemplate]).thing

  const toHome = signedIn && isPublic ? (
    <button type="button" onClick={() => void loadHome()} className={BTN_LINK}>{HOME.title(things.many)}</button>
  ) : null

  const screen = () => {
    switch (step) {
      case 'home':
        return (
          <YourTimetables
            schoolName={schoolName}
            runsLeft={runsLeft}
            schedules={schedules}
            opening={opening}
            error={homeError}
            things={things}
            hasSetup={!!savedSetup}
            onOpen={(id) => void openSchedule(id)}
            onRename={renameOne}
            onRemove={removeOne}
            onNew={() => startOver(null)}
            onEditSetup={() => startOver(savedSetup)}
            onDelete={removeWorkspace}
          />
        )
      case 'signIn':
        return (
          <SaveStep
            purpose="signIn"
            note={saveNote}
            building={building}
            onBack={() => {
              const st = useTimetableGeneratorStore.getState()
              go(backFromSignIn(signInFrom, { setup: !!st.setup, run: st.runs.length > 0 }))
            }}
            onSaved={async (workspace) => {
              takeWorkspace(workspace)
              setSaveNote(null)
              const request = pendingRequest.current
              pendingRequest.current = null
              // Signed in in the middle of a build: carry on with it. Otherwise, their timetables.
              if (request && useTimetableGeneratorStore.getState().setup) await runBuild(request)
              else await loadHome()
            }}
          />
        )
      case 'describe':
        return (
          <div className="flex flex-col gap-4">
            {toHome && <HeaderBack inBody onClick={() => void loadHome()}>{HOME.title(things.many)}</HeaderBack>}
            {isPublic && !signedIn && !hasToken && (
              <button type="button" onClick={() => askToSignIn(null)} className={`${BTN_LINK} self-end`}>{HOME.signInLink}</button>
            )}
            {flash && <p role="status" className="rounded-xl bg-cyan-50 px-4 py-3 text-[15px] text-cyan-800">{flash}</p>}
            <DescribeStep mode={mode} service={gen} templateCopy={templateCopy} initialTemplate={initialTemplate} intro={isPublic} onRead={() => go('check')} />
          </div>
        )
      case 'check':
        return setup ? (
          <CheckStep
            mode={mode}
            service={gen}
            templateCopy={templateCopy}
            runsLeft={isPublic && signedIn ? runsLeft : undefined}
            focusChange={focusChange}
            onBack={() => go('describe')}
            onBuild={() => runBuild({})}
          />
        ) : null
      case 'save':
        return setup ? (
          <SaveStep
            setup={setup}
            copy={copy}
            building={building}
            note={saveNote}
            onBack={() => go(returnTo)}
            onSaved={async (workspace) => {
              takeWorkspace(workspace)
              setSaveNote(null)
              const request = pendingRequest.current ?? {}
              pendingRequest.current = null
              await runBuild(request)
            }}
          />
        ) : null
      case 'result':
        return (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 print:hidden">
              <HeaderBack inBody onClick={() => go('check')}>{RESULT.back(copy.noun)}</HeaderBack>
              {toHome}
            </div>
            <ResultStep
              mode={mode}
              service={svc}
              copy={copy}
              runsLeft={runsLeft}
              schoolName={schoolName}
              builtIn={builtIn}
              notice={notice}
              building={building}
              onRebuild={runBuild}
              onSeeIncluded={isPublic ? () => {
                setAfterUsed(false)
                go('after')
              } : undefined}
              actions={resultActions}
              onCheckingChange={setSwapPending}
              onExpired={isPublic ? () => askToSignIn(HOME.expired) : undefined}
            />
          </div>
        )
      case 'nothingFits':
        return setup ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <HeaderBack inBody onClick={() => go('check')}>{RESULT.back(copy.noun)}</HeaderBack>
              {runCount > 0 && <button type="button" onClick={() => go('result')} className={BTN_LINK}>{AFTER.back(thing)}</button>}
            </div>
            <NothingFits
              setup={setup}
              copy={copy}
              mode={mode}
              explanation={failure?.explanation}
              message={failure?.message}
              instruction={failure?.instruction}
              runsLeft={runsLeft}
              schoolName={schoolName}
              busyFix={busyFix}
              building={building}
              error={fixError}
              onUseFix={(fix) => void tryFix(fix)}
              onSayDifferently={() => {
                go('check')
                setFocusChange(true)
              }}
              onUndoChange={failure?.undoable ? undoChange : undefined}
              closest={closestSlot(failure, mode, setup, copy)}
            />
          </div>
        ) : null
      case 'after':
        return setup || savedSetup ? (
          <AfterFree
            setup={(setup ?? savedSetup)!}
            copy={copy}
            service={svc}
            used={afterUsed}
            runsLeft={runsLeft}
            schoolName={schoolName}
            made={runsLeft !== undefined ? FREE_RUNS - runsLeft : runCount}
            onOpenTimetables={() => void loadHome()}
            onBack={runCount > 0 ? () => go('result') : undefined}
          />
        ) : null
    }
  }

  return (
    <div className={`${BODY_FONT} flex flex-col gap-4`}>
      <div ref={banner} aria-live="polite" className="scroll-mt-28 print:hidden empty:hidden">
        {building && step !== 'save' ? (
          <p className="rounded-xl bg-cyan-50 px-4 py-3 text-[15px] text-cyan-800">{BUILDING.live(thing)}</p>
        ) : problem?.paused ? (
          <p role="status" className="rounded-xl bg-fill px-4 py-3 text-[15px] text-slate-700">{problem.text}</p>
        ) : problem ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-[15px] text-amber-900">
              {problem.text}
              {problem.notCounted && ` ${BUILDING.notCounted}`}
            </p>
            <button type="button" disabled={swapPending} onClick={() => void runBuild(lastRequest.current)} className={BTN_SECONDARY}>
              {BUILDING.tryAgain}
            </button>
          </div>
        ) : undoNotSaved && undoNotSaved.paused ? (
          <p role="status" className="rounded-xl bg-fill px-4 py-3 text-[15px] text-slate-700">
            {NOTHING_FITS.undoNotSaved(isPublic)} {undoNotSaved.paused}
          </p>
        ) : undoNotSaved ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-[15px] text-amber-900">{NOTHING_FITS.undoNotSaved(isPublic)}</p>
            <button type="button" disabled={savingUndo} onClick={saveUndoAgain} className={BTN_SECONDARY}>
              {BUILDING.tryAgain}
            </button>
          </div>
        ) : null}
      </div>
      {screen()}
    </div>
  )
}
