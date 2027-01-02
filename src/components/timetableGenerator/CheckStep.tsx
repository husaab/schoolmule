'use client'
// Check: "Here's what I understood". The cards (week, people, lessons, rules) on the left, and the
// questions, quick check, Change anything box and "Make my timetable" on the right. Every edit goes
// through the store's applyPatch, so it can be undone. Shared by the free page and the in-app planner:
// no route-group providers, no toast, and the calls come from `service` or `mode`.

import { useEffect, useMemo, useRef, useState } from 'react'
import HeaderBack from '@/components/shell/HeaderBack'
import { patchFrom, type CardId } from '@/lib/timetable/edits'
import { defaultAnswerIds, questionMarks } from '@/lib/timetable/questions'
import type { QuickCheck, TimetableSetup } from '@/lib/timetable/types'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { setupCounts, trackTimetable } from './analytics'
import { CHECK, ERRORS, QUICK, TEMPLATE_COPY, buildNote, type Template, type TemplateCopy } from './copy'
import { serviceFor, type GeneratorService } from './service'
import ChangeBox from './check/ChangeBox'
import LessonsTable from './check/LessonsTable'
import NotesPanel from './check/NotesPanel'
import PeopleCard from './check/PeopleCard'
import QuestionsPanel, { goToQuestion } from './check/QuestionsPanel'
import QuickCheckPanel from './check/QuickCheckPanel'
import RulesList from './check/RulesList'
import WeekCard from './check/WeekCard'
import { BODY_FONT } from './check/ui'

export { ChangeBox, LessonsTable, PeopleCard, QuestionsPanel, QuickCheckPanel, RulesList, WeekCard }
export { default as RuleEditor } from './check/RuleEditor'

export interface CheckStepProps {
  /** "Make my timetable" was pressed, after unanswered questions took their first option. */
  onBuild: () => void | Promise<void>
  /** Back to Describe. */
  onBack?: () => void
  /** 'public' (the default from the store) or 'app'. Picks the calls when `service` isn't given. */
  mode?: 'public' | 'app'
  service?: GeneratorService
  /** The template words; server templates override TEMPLATE_COPY here once they exist. */
  templateCopy?: Record<Template, TemplateCopy>
  /** Free timetables left, for the line under the button. */
  runsLeft?: number
  /** Open with the cursor in the Change anything box ("Say it differently" on Nothing fits). */
  focusChange?: boolean
}

const FLASH_MS = 2400
const CHECK_DELAY_MS = 800

export default function CheckStep({ onBuild, onBack, mode, service, templateCopy = TEMPLATE_COPY, runsLeft, focusChange = false }: CheckStepProps) {
  const storeMode = useTimetableGeneratorStore((s) => s.mode)
  const setup = useTimetableGeneratorStore((s) => s.setup)
  const readResult = useTimetableGeneratorStore((s) => s.readResult)
  const answers = useTimetableGeneratorStore((s) => s.answers)
  const error = useTimetableGeneratorStore((s) => s.error)
  const applyPatch = useTimetableGeneratorStore((s) => s.applyPatch)
  const answer = useTimetableGeneratorStore((s) => s.answer)
  const flow = mode ?? storeMode
  const svc = useMemo(() => service ?? serviceFor(flow), [service, flow])

  // Cards the last "Change anything" touched light up for a moment.
  const [flash, setFlash] = useState<CardId[]>([])
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const highlight = (cards: CardId[]) => {
    clearTimeout(flashTimer.current)
    setFlash(cards)
    flashTimer.current = setTimeout(() => setFlash([]), FLASH_MS)
  }
  useEffect(() => () => clearTimeout(flashTimer.current), [])

  // The quick check comes from the backend. After a change it is asked again (public flow only);
  // only the answer for the setup on screen counts.
  const [live, setLive] = useState<{ setup: TimetableSetup; result: QuickCheck } | null>(null)
  const [checkMessage, setCheckMessage] = useState<string | null>(null)
  const checkSeq = useRef(0)
  useEffect(() => {
    if (!svc.check || !setup || setup === readResult?.setup) return
    const ask = svc.check
    const timer = setTimeout(() => {
      const n = ++checkSeq.current
      void ask(setup).then((out) => {
        if (n !== checkSeq.current) return
        if (out.ok) {
          setLive({ setup, result: out.value })
          setCheckMessage(null)
        } else {
          setCheckMessage(out.message)
        }
      })
    }, CHECK_DELAY_MS)
    return () => clearTimeout(timer)
  }, [setup, readResult, svc])

  const [building, setBuilding] = useState(false)
  const [buildError, setBuildError] = useState<string | null>(null)
  // A second click before the first build starts must not spend another free timetable.
  const buildingRef = useRef(false)

  if (!setup) {
    return (
      <div className={`${BODY_FONT} flex flex-col gap-4 text-slate-900`}>
        {onBack && <HeaderBack inBody onClick={onBack}>{CHECK.back}</HeaderBack>}
        <p className="text-slate-600">{CHECK.nothing}</p>
      </div>
    )
  }

  const copy = templateCopy[setup.template] ?? TEMPLATE_COPY[setup.template]
  const commit = (next: TimetableSetup) => {
    const patch = patchFrom(setup, next)
    return patch.length === 0 || applyPatch(patch)
  }

  const fresh = setup === readResult?.setup ? readResult.quickCheck : live?.setup === setup ? live.result : null
  const shownCheck = fresh ?? live?.result ?? readResult?.quickCheck ?? null
  const checkNote = checkMessage ?? (fresh ? null : svc.check ? QUICK.checking : QUICK.stale)

  const build = async () => {
    if (buildingRef.current) return
    setBuildError(null)
    if (!setup.activities.length && !setup.pairings) return setBuildError(CHECK.needsLessons(copy.lesson.one))
    buildingRef.current = true
    setBuilding(true)
    // Unanswered questions take my suggestion. One that no longer fits the setup is skipped: a default
    // never stops the build.
    let defaulted = 0
    for (const id of defaultAnswerIds(readResult, answers, setup)) if (answer(id, 0)) defaulted += 1
    const latest = useTimetableGeneratorStore.getState().setup ?? setup
    trackTimetable('tt_build', latest.template, { ...setupCounts(latest), defaulted })
    try {
      await onBuild()
    } catch {
      // The page shows its own build errors; a throw that gets this far still says something.
      setBuildError(ERRORS.generic)
    } finally {
      buildingRef.current = false
      setBuilding(false)
    }
  }

  const marks = questionMarks(readResult, answers, setup)

  const lit = (card: CardId) => flash.includes(card)

  return (
    <div className={`${BODY_FONT} flex flex-col gap-6 text-slate-900`}>
      {onBack && <HeaderBack inBody onClick={onBack}>{CHECK.back}</HeaderBack>}
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{CHECK.title}</h1>
        <p className="max-w-[760px] text-base leading-relaxed text-slate-600">{CHECK.lead}</p>
        {readResult?.summary && <p className="max-w-[760px] text-[15px] leading-relaxed text-slate-900">{readResult.summary}</p>}
      </div>

      <div aria-live="polite">
        {error && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
          <WeekCard setup={setup} copy={copy} highlighted={lit('week')} commit={commit} />
          <PeopleCard setup={setup} copy={copy} highlighted={lit('people')} commit={commit} />
          <LessonsTable setup={setup} copy={copy} highlighted={lit('lessons')} commit={commit} suggested={marks.activityIds} />
          <RulesList setup={setup} copy={copy} highlighted={lit('rules')} commit={commit} asks={marks.rules} onAsk={goToQuestion} />
        </div>

        <aside className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
          <QuestionsPanel />
          <NotesPanel readResult={readResult} setup={setup} />
          <QuickCheckPanel check={shownCheck} note={checkNote} />
          <ChangeBox service={svc} onChanged={highlight} autoFocus={focusChange} />
          <section className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => void build()}
              disabled={building}
              className="flex min-h-[54px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-5 text-[17px] font-medium text-on-accent transition-colors hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
            >
              {building ? copy.building : copy.build}
            </button>
            <div aria-live="polite">
              {buildError && <p role="alert" className="text-center text-sm text-rose-700">{buildError}</p>}
            </div>
            <p className="text-center text-[13px] leading-normal text-slate-600">{buildNote(flow, runsLeft)}</p>
          </section>
        </aside>
      </div>
    </div>
  )
}
