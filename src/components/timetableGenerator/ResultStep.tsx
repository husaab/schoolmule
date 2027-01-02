'use client'
// Your timetable: the options, the week by class, teacher or room, swaps checked against the rules,
// the rules check, Change something, and print, download and share. Shared by the free page and
// the in-app planner (no counter, no files or links unless its service has them).
//
// A swap shows at once, then the backend checks it: a Must it breaks puts it back and says why, a
// Prefer it misses stays with an amber note, otherwise "Swapped. Everything still fits." On the free
// page a kept swap (or an Undo) is saved to the workspace after a short pause, last write wins.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Printer, Undo2 } from 'lucide-react'
import type { FlowOption } from '@/lib/timetable/flow'
import { scheduleGrid, viewChoices } from '@/lib/timetable/grid'
import { movedPins } from '@/lib/timetable/result'
import { createSaveQueue, type SaveState } from '@/lib/timetable/saveQueue'
import { nextPick, replyApplies, toneStyle, uncheckedSwapText, type PickEvent, type SwapTicket, type SwapTone } from '@/lib/timetable/swapUi'
import type { TimetableSession } from '@/lib/timetable/types'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { trackTimetable } from './analytics'
import { RESULT, countOf, thingOf, type TemplateCopy } from './copy'
import FlowBar, { BTN_LINK, BTN_OUTLINE, BTN_SECONDARY } from './FlowBar'
import type { BuildRequest, FlowService } from './flowService'
import { BODY_FONT } from './check/ui'
import ChangeSomething from './result/ChangeSomething'
import ExportMenu from './result/ExportMenu'
import { PRINT_CSS } from './result/files'
import OptionsBar from './result/OptionsBar'
import RulesCheckPanel from './result/RulesCheckPanel'
import ScheduleGrid from './result/ScheduleGrid'
import SharePanel from './result/SharePanel'
import { PickChips, ViewSwitch, type GridView } from './result/ViewControls'

export interface ResultStepProps {
  mode: 'public' | 'app'
  service: FlowService
  copy: TemplateCopy
  /** Free page only: the counter in the top row. */
  runsLeft?: number
  schoolName?: string
  /** Seconds the build took; null for a timetable opened from "Your timetables". */
  builtIn: number | null
  /** A line over the options, such as "Fixed: …". */
  notice?: string
  /** A build is running, from here or from another step. */
  building: boolean
  onRebuild: (request: BuildRequest) => void | Promise<void>
  /** Free page, schools: "See what's included". */
  onSeeIncluded?: () => void
  /**
   * More buttons for the top row (in the planner: keep this option as a draft). `busy` while a swap
   * is being checked or a build runs: they wait, so a swap about to be refused is never kept.
   */
  actions?: (option: FlowOption, sessions: TimetableSession[], busy: boolean) => ReactNode
  /** A swap is being checked: the page holds back Try again until it's answered. */
  onCheckingChange?: (checking: boolean) => void
  /** Free page: the workspace's session ended (a share link couldn't be made or turned off). */
  onExpired?: () => void
}

type Line = { tone: SwapTone; text: string } | null
const SAVE_DELAY_MS = 800

export default function ResultStep({
  mode, service, copy, runsLeft, schoolName, builtIn, notice, building, onRebuild, onSeeIncluded, actions, onCheckingChange, onExpired,
}: ResultStepProps) {
  const setup = useTimetableGeneratorStore((s) => s.setup)
  const runs = useTimetableGeneratorStore((s) => s.runs)
  const selectedOption = useTimetableGeneratorStore((s) => s.selectedOption)
  const sessions = useTimetableGeneratorStore((s) => s.sessions)
  const undoDepth = useTimetableGeneratorStore((s) => s.undoStack.length)
  const storeView = useTimetableGeneratorStore((s) => s.view)
  const pick = useTimetableGeneratorStore((s) => s.pick)
  const swap = useTimetableGeneratorStore((s) => s.swap)
  const undo = useTimetableGeneratorStore((s) => s.undo)
  const selectOption = useTimetableGeneratorStore((s) => s.selectOption)
  const loadSessions = useTimetableGeneratorStore((s) => s.loadSessions)
  const setView = useTimetableGeneratorStore((s) => s.setView)

  const run = runs.at(-1)
  const option = run?.options.find((o) => o.index === selectedOption) ?? run?.options[0]

  const [selected, setSelected] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [line, setLine] = useState<Line>(null)
  const [warnings, setWarnings] = useState<{ depth: number; text: string }[]>([])
  const [saveState, setSaveState] = useState<{ state: SaveState; message?: string } | null>(null)
  // Hand moves per option, so going to another option and back keeps them.
  const [edits, setEdits] = useState<Record<number, TimetableSession[]>>({})
  const [action, setAction] = useState<'lock' | 'change' | null>(null)

  // A new run starts clean (adjusting state while rendering, not in an effect).
  const [shownRun, setShownRun] = useState(run)
  if (run !== shownRun) {
    setShownRun(run)
    setEdits({})
    setSelected(null)
    setLine(null)
    setWarnings([])
  }
  // The button that started a build says so until that build ends.
  const [wasBuilding, setWasBuilding] = useState(building)
  if (building !== wasBuilding) {
    setWasBuilding(building)
    if (!building) setAction(null)
  }

  const [queue] = useState(() =>
    service.saveSchedule
      ? createSaveQueue<TimetableSession[]>(
          async (id, value) => {
            const out = await service.saveSchedule!(id, value)
            if (out.ok) return { ok: true }
            // A limit or an ended session in their own words; anything else says what to do next.
            return { ok: false, message: (out.rateLimited || out.expired) && out.message ? out.message : RESULT.saveFailed }
          },
          { delayMs: SAVE_DELAY_MS, errorMessage: RESULT.saveFailed, onState: (state, message) => setSaveState({ state, message }) },
        )
      : null,
  )
  useEffect(() => () => void queue?.flush(), [queue])

  // A swap waiting for its check, and whether this screen is still open. A reply only counts for the
  // screen it was asked about (replyApplies); leaving while one is out takes that swap back, since it
  // was never confirmed.
  const live = useRef(true)
  const pending = useRef<SwapTicket | null>(null)
  useEffect(() => {
    const out = pending
    live.current = true
    return () => {
      live.current = false
      const ticket = out.current
      out.current = null
      if (!ticket) return
      const st = useTimetableGeneratorStore.getState()
      if (st.sessions === ticket.sessions && st.undoStack.length === ticket.depth) st.undo()
    }
  }, [])
  useEffect(() => {
    if (!queue) return
    const onLeave = (e: BeforeUnloadEvent) => {
      if (queue.pending()) e.preventDefault()
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [queue])

  const view: GridView = storeView === 'teacher' || storeView === 'room' ? storeView : 'class'
  const choices = useMemo(() => (setup ? viewChoices(setup, view) : []), [setup, view])
  const current = choices.find((c) => c.id === pick) ?? choices[0] ?? null
  const model = useMemo(() => (setup && current ? scheduleGrid(setup, sessions, view, current.id) : null), [setup, sessions, view, current])

  if (!setup || !run || !option) return null

  const thing = thingOf(setup.template)
  const by = { class: copy.one.groups, teacher: copy.one.people, room: copy.one.places }[view]
  const canSwap = mode === 'app' || run.id !== ''
  const busy = checking || building
  const moved = movedPins(option.sessions, sessions).length > 0
  const scheduleId = option.scheduleId

  const remember = () => {
    const now = useTimetableGeneratorStore.getState().sessions
    setEdits((e) => ({ ...e, [option.index]: now }))
    if (queue && scheduleId) queue.push(scheduleId, now)
  }

  const doSwap = async (a: string, b: string) => {
    const before = useTimetableGeneratorStore.getState().sessions
    swap(a, b)
    const sent = useTimetableGeneratorStore.getState()
    const after = sent.sessions
    if (after === before) return
    const depth = sent.undoStack.length
    const ticket: SwapTicket = { sessions: after, depth, run: sent.runs.at(-1), option: sent.selectedOption }
    pending.current = ticket
    setChecking(true)
    onCheckingChange?.(true)
    setLine({ tone: 'info', text: RESULT.checking })
    const out = await service.checkSwap({ runId: run.id, optionIndex: option.index, sessions: after, a, b })
    if (pending.current === ticket) pending.current = null
    if (!live.current) return
    setChecking(false)
    onCheckingChange?.(false)
    const now = useTimetableGeneratorStore.getState()
    if (!replyApplies(ticket, { sessions: now.sessions, depth: now.undoStack.length, run: now.runs.at(-1), option: now.selectedOption, live: live.current })) {
      // Something else moved since (a new run, an Undo, another option): this reply is about a grid
      // that isn't on screen any more.
      return setLine(null)
    }
    if (!out.ok) {
      undo()
      return setLine({ tone: 'error', text: uncheckedSwapText(out, RESULT.swapFailed) })
    }
    const { tone, message } = out.value
    if (tone !== 'ok' && tone !== 'warn') {
      // A Must would break: put it back and say which.
      undo()
      return setLine({ tone: 'error', text: message || RESULT.swapFailed })
    }
    if (Array.isArray(out.value.sessions) && out.value.sessions.length) useTimetableGeneratorStore.setState({ sessions: out.value.sessions })
    setLine({ tone, text: message || RESULT.swapped })
    if (tone === 'warn' && message) setWarnings((w) => [...w, { depth, text: message }])
    remember()
  }

  const onPickEvent = (event: PickEvent) => {
    const out = nextPick(selected, event, { busy })
    setSelected(out.selected)
    if (out.swap) void doSwap(out.swap[0], out.swap[1])
    else if (out.selected && out.selected !== selected) setLine({ tone: 'info', text: RESULT.pickSecond })
    else if (!out.selected && selected) setLine({ tone: 'info', text: RESULT.stopped })
  }

  const onUndo = () => {
    undo()
    const depth = useTimetableGeneratorStore.getState().undoStack.length
    setWarnings((w) => w.filter((x) => x.depth <= depth))
    setSelected(null)
    setLine({ tone: 'info', text: RESULT.undone })
    remember()
  }

  const choose = (index: number) => {
    if (index === option.index) return
    selectOption(index)
    const kept = edits[index]
    if (kept) loadSessions(kept)
    setSelected(null)
    setLine(null)
    setWarnings([])
  }

  const changeView = (next: GridView) => {
    setView(next, null)
    setSelected(null)
    setLine(null)
  }

  /** A hand move that wasn't saved: the whole week of each option moved by hand goes again. */
  const saveAgain = () => {
    if (!queue) return
    const now = useTimetableGeneratorStore.getState().sessions
    for (const o of run.options) {
      const week = o.index === option.index ? now : edits[o.index]
      if (week && o.scheduleId) queue.push(o.scheduleId, week)
    }
    void queue.flush()
  }

  const lock = async () => {
    setAction('lock')
    await queue?.flush()
    await onRebuild({ pins: movedPins(option.sessions, sessions), ...(scheduleId ? { baseScheduleId: scheduleId } : {}) })
  }

  const print = () => {
    trackTimetable('tt_export', setup.template, { print: 1 })
    window.print()
  }

  const count = model ? countOf(model.lessonCount, copy.lesson.one, copy.lesson.many) : ''
  const idle = current
    ? !canSwap ? RESULT.noSwap : RESULT.line(current.name, count)
    : RESULT.nobody(copy.labels[view === 'class' ? 'groups' : view === 'teacher' ? 'people' : 'places'])
  const shown = line ?? { tone: 'info' as const, text: idle }
  const optionName = option.title || RESULT.option(run.options.findIndex((o) => o.index === option.index) + 1)
  const noPlaces = view === 'room' && setup.places.length === 0

  return (
    <div className={`${BODY_FONT} flex flex-col gap-5 text-slate-900`}>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <FlowBar school={schoolName} runsLeft={mode === 'public' ? runsLeft : undefined}>
        <button type="button" onClick={print} className={BTN_SECONDARY}>
          <Printer className="size-4" aria-hidden />
          {RESULT.print}
        </button>
        {service.exportFile && scheduleId && (
          <ExportMenu scheduleId={scheduleId} view={view} by={by} title={optionName} template={setup.template} exportFile={service.exportFile} />
        )}
        {service.share && scheduleId && (
          <SharePanel scheduleId={scheduleId} template={setup.template} lessons={sessions.length} share={service.share} unshare={service.unshare} onExpired={onExpired} />
        )}
        {actions?.(option, sessions, busy)}
      </FlowBar>

      <div className="flex flex-col gap-1.5 print:hidden">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-[34px]">{RESULT.title(thing)}</h1>
        <p className="text-base text-slate-600">{RESULT.built(builtIn, run.options.length)}</p>
        {notice && <p className="mt-1 self-start rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-[15px] font-medium text-cyan-800">{notice}</p>}
      </div>

      <OptionsBar options={run.options} selected={option.index} onSelect={choose} disabled={busy} />

      <div className="flex flex-wrap items-start gap-5">
        <section className="flex min-w-0 flex-[999_1_640px] flex-col gap-3.5 rounded-2xl border border-line bg-white p-4 sm:p-[18px] print:border-0 print:p-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5 print:hidden">
            <ViewSwitch view={view} copy={copy} onChange={changeView} />
            {canSwap && (
              <div className="flex flex-wrap items-center gap-2">
                <span aria-live="polite" className="text-[13px] text-slate-500">
                  {saveState?.state === 'saving' ? RESULT.saving : saveState?.state === 'saved' ? RESULT.saved : ''}
                </span>
                <button type="button" onClick={onUndo} disabled={undoDepth === 0 || busy} className={BTN_SECONDARY}>
                  <Undo2 className="size-4" aria-hidden />
                  {RESULT.undo}
                </button>
                <button
                  type="button"
                  onClick={() => void lock()}
                  disabled={!moved || busy}
                  title={moved ? undefined : RESULT.lockHint}
                  className={BTN_OUTLINE}
                >
                  {action === 'lock' ? RESULT.locking : RESULT.lock}
                </button>
              </div>
            )}
          </div>
          {saveState?.state === 'error' && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-amber-50 px-3 py-2 print:hidden">
              <p className="text-sm text-amber-900">{saveState.message || RESULT.saveFailed}</p>
              <button type="button" onClick={saveAgain} className={BTN_SECONDARY}>{RESULT.saveAgain}</button>
            </div>
          )}
          {mode === 'public' && moved && canSwap && <p className="text-[13px] text-slate-500 print:hidden">{RESULT.lockNote}</p>}
          <PickChips choices={choices} value={current?.id ?? null} label={RESULT.pick(by)} onChange={(id) => {
            setView(view, id)
            setSelected(null)
            setLine(null)
          }} />

          {noPlaces ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-7 text-[15px] leading-relaxed text-slate-600">{RESULT.noPlaces(copy.labels.places, copy.one)}</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              <div aria-live="polite" className={`flex min-h-10 items-center rounded-[10px] px-3 text-sm font-medium print:hidden ${toneStyle(shown.tone)}`}>
                {shown.text}
              </div>
              {model && current && (
                <div data-tt-print="">
                  <h2 className="mb-2 hidden font-display text-lg font-semibold print:block">{RESULT.printTitle(current.name, optionName)}</h2>
                  <ScheduleGrid
                    model={model}
                    selected={selected}
                    disabled={busy}
                    {...(canSwap
                      ? {
                          onPick: (key: string) => onPickEvent({ type: 'pick', key }),
                          onDrop: (from: string, to: string) => onPickEvent({ type: 'drop', from, to }),
                          onCancel: () => onPickEvent({ type: 'cancel' }),
                        }
                      : {})}
                  />
                </div>
              )}
              {canSwap && (
                <p className="text-[13px] text-slate-500 print:hidden">
                  {RESULT.hint} <span className="sr-only">{RESULT.keys}</span>
                </p>
              )}
            </div>
          )}
        </section>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 print:hidden">
          <RulesCheckPanel setup={setup} metrics={option.metrics} copy={copy} warnings={warnings.map((w) => w.text)} moved={moved} />
          <ChangeSomething
            mode={mode}
            busy={busy}
            working={action === 'change'}
            onSubmit={(instruction) => {
              setAction('change')
              void onRebuild({ instruction })
            }}
          />
          {mode === 'public' && setup.template === 'school' && onSeeIncluded && (
            <section className="flex flex-col gap-2 rounded-2xl border border-cyan-200 bg-cyan-50 p-[18px]">
              <h2 className="font-display text-[17px] font-semibold text-cyan-900">{RESULT.promoTitle}</h2>
              <p className="text-sm leading-normal text-cyan-900">{RESULT.promoText}</p>
              <button type="button" onClick={onSeeIncluded} className={BTN_LINK}>{RESULT.promoLink}</button>
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
