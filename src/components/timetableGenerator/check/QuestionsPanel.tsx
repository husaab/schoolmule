'use client'
// Up to about 3 questions from the read, each with one-click answers. An answer applies its patch.
// A choice can be changed while it is still the latest change; after that, the cards are the place.
// A question that hand edits have overtaken (its patch points at things that moved) is retired.

import { useState } from 'react'
import { openQuestionIds, retiredQuestionIds } from '@/lib/timetable/questions'
import type { TimetableSetup } from '@/lib/timetable/types'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { trackTimetable } from '../analytics'
import { QUESTIONS } from '../copy'

/** The element of a question, for the rules' "Answer" chip to take the person to. */
export const questionElementId = (questionId: string) => `tt-question-${questionId.replace(/[^A-Za-z0-9_-]/g, '_')}`

/** Scrolls to a question and puts focus on its first answer. */
export function goToQuestion(questionId: string) {
  const el = document.getElementById(questionElementId(questionId))
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
}

export default function QuestionsPanel() {
  const readResult = useTimetableGeneratorStore((s) => s.readResult)
  const answers = useTimetableGeneratorStore((s) => s.answers)
  const setup = useTimetableGeneratorStore((s) => s.setup)
  const answer = useTimetableGeneratorStore((s) => s.answer)
  const undo = useTimetableGeneratorStore((s) => s.undo)
  const [last, setLast] = useState<{ questionId: string; after: TimetableSetup | null } | null>(null)

  const questions = readResult?.questions ?? []
  if (!questions.length || !setup) return null
  const retired = new Set(retiredQuestionIds(readResult, answers, setup))
  const left = openQuestionIds(readResult, answers, setup).length
  const canChange = (questionId: string) => last?.questionId === questionId && last.after === setup

  const pick = (questionId: string, index: number) => {
    const chosen = answers[questionId]
    if (chosen === index) return
    if (chosen !== undefined) {
      if (!canChange(questionId)) return
      undo()
    }
    if (!answer(questionId, index)) return
    const state = useTimetableGeneratorStore.getState()
    setLast({ questionId, after: state.setup })
    trackTimetable('tt_question_answered', setup.template, {
      answered: Object.keys(state.answers).length,
      left: state.setup ? openQuestionIds(state.readResult, state.answers, state.setup).length : 0,
    })
  }

  return (
    <section aria-labelledby="tt-questions" className="flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <h2 id="tt-questions" className="font-display text-lg font-semibold text-amber-900">{QUESTIONS.title(left, retired.size)}</h2>
      {questions.map((q, i) => {
        const chosen = answers[q.id]
        const locked = chosen !== undefined && !canChange(q.id)
        const border = i > 0 ? 'border-t border-amber-200 pt-3.5' : ''
        if (retired.has(q.id)) {
          return (
            <div key={q.id} id={questionElementId(q.id)} className={`flex flex-col gap-1 ${border}`}>
              <p className="text-[15px] leading-normal text-slate-500">{q.text}</p>
              <p className="text-[13px] text-amber-900">{QUESTIONS.retired}</p>
            </div>
          )
        }
        return (
          <div key={q.id} id={questionElementId(q.id)} className={`flex flex-col gap-2.5 ${border}`}>
            <p className="text-[15px] leading-normal text-slate-900">{q.text}</p>
            <div className="flex flex-wrap gap-2">
              {q.options.map((o, k) => {
                const on = chosen === k
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    disabled={locked && !on}
                    onClick={() => pick(q.id, k)}
                    className={`min-h-10 cursor-pointer rounded-[10px] border px-3.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 ${
                      on ? 'border-accent bg-accent text-on-accent' : 'border-amber-300 bg-white text-slate-900 hover:bg-amber-100'
                    }`}
                  >
                    {o.label}
                  </button>
                )
              })}
            </div>
            {locked && <p className="text-[13px] text-amber-900">{QUESTIONS.locked}</p>}
          </div>
        )
      })}
    </section>
  )
}
