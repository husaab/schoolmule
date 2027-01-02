'use client'

// What a generate that didn't work says on the schedule page, always in plain words. Nothing fits:
// the explanation's causes (with their numbers as bars) and its fixes, each with "Use this fix".
// Busy, a limit or an error: the message and Try again. The new scheduler not switched on: the
// message alone, since trying again won't change it. A read-only school: its one sentence as a plain
// notice, as SchoolMule says it everywhere. An older answer: its list of reasons.

import React from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { causeBars } from '@/lib/timetable/nothingFits'
import type { GenerateOutcome } from '@/services/schedulePlannerService'
import type { GenerateExplanation } from '@/services/types/schedulePlanner'

export type GenerateFailure = Extract<GenerateOutcome, { ok: false }>
type Fix = GenerateExplanation['fixes'][number]

const WORDS = {
  title: 'No timetable fits the current setup',
  causes: (n: number) => (n === 1 ? "Here's what doesn't fit" : `${n} things don't fit`),
  fixes: 'Ways to fix it',
  noFixes: 'There is no quick fix this time. Change the details below, then generate again.',
  useFix: 'Use this fix',
  usingFix: 'Trying this fix',
  fixNote: 'A fix changes your planner\'s setup, then generates again. Published timetables aren\'t changed.',
  used: 'A fix was saved to your planner. Generate again to get new fixes.',
  reasons: 'What stops it:',
  tryAgain: 'Try again',
}

interface Props {
  failure: GenerateFailure
  onTryAgain: () => void
  onUseFix: (fix: Fix) => void
  busy: boolean
  busyFix: string | null
  fixError: string | null
  /** A fix from this answer was saved: none of its fixes can be used again. */
  used?: boolean
}

const GenerateFailurePanel: React.FC<Props> = ({ failure, onTryAgain, onUseFix, busy, busyFix, fixError, used = false }) => {
  const explanation = failure.explanation
  if (failure.kind === 'infeasible' && explanation) {
    return (
      <div className="mb-4 flex flex-col gap-4">
        <section aria-labelledby="gen-causes" className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <h3 id="gen-causes" className="font-display text-lg font-semibold text-slate-900">
            {explanation.causes.length ? WORDS.causes(explanation.causes.length) : WORDS.title}
          </h3>
          {!explanation.causes.length && <p className="text-sm text-slate-700">{failure.message}</p>}
          {explanation.causes.map((c, i) => {
            const bars = causeBars(c.numbers)
            return (
              <div key={i} className="flex flex-col gap-2">
                <p className="text-sm leading-relaxed text-slate-800">{c.text}</p>
                {bars.length > 0 && (
                  <dl className="flex max-w-md flex-col gap-2">
                    {bars.map((b) => (
                      <div key={b.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                        <dt className="text-sm text-slate-700">{b.label}</dt>
                        <dd className="text-sm font-semibold tabular-nums">{b.value}</dd>
                        <div className="col-span-2 h-2.5 rounded-full bg-white" aria-hidden>
                          <div
                            className={`h-2.5 rounded-full ${b.tone === 'need' ? 'bg-amber-500' : 'bg-cyan-700'}`}
                            style={{ width: `${b.percent}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            )
          })}
        </section>
        <section aria-labelledby="gen-fixes" className="flex flex-col gap-2">
          <h3 id="gen-fixes" className="font-display text-lg font-semibold text-slate-900">{WORDS.fixes}</h3>
          {explanation.fixes.length === 0 && <p className="text-sm text-slate-600">{WORDS.noFixes}</p>}
          <ul className="flex flex-col gap-2">
            {explanation.fixes.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4">
                <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-0.5">
                  <span className="font-semibold text-slate-900">{f.title}</span>
                  {f.detail && <span className="text-sm text-slate-600">{f.detail}</span>}
                </div>
                <button
                  type="button"
                  disabled={busy || used}
                  onClick={() => onUseFix(f)}
                  className="rounded-lg bg-accent px-4 py-1.5 text-sm font-medium text-white transition hover:bg-accent-strong disabled:opacity-50 cursor-pointer"
                >
                  {busyFix === f.id ? WORDS.usingFix : WORDS.useFix}
                </button>
              </li>
            ))}
          </ul>
          <div aria-live="polite">
            {fixError && <p role="alert" className="text-sm text-rose-700">{fixError}</p>}
            {used && !fixError && <p className="text-sm text-slate-700">{WORDS.used}</p>}
          </div>
          {explanation.fixes.length > 0 && !used && <p className="text-xs text-slate-500">{WORDS.fixNote}</p>}
        </section>
      </div>
    )
  }

  if (failure.kind === 'readOnly') {
    return <p role="status" className="mb-4 rounded-lg bg-fill px-4 py-3 text-sm text-slate-700">{failure.message}</p>
  }

  const diagnostics = failure.kind === 'infeasible' ? failure.failure?.diagnostics ?? [] : []
  return (
    <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4">
      <div className="flex items-start gap-2">
        <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-semibold text-red-800">{failure.kind === 'infeasible' ? WORDS.title : failure.message}</p>
          {diagnostics.length > 0 ? (
            <>
              <p className="text-sm text-red-700">{WORDS.reasons}</p>
              <ul className="ml-5 list-disc space-y-0.5 text-sm text-red-700">
                {diagnostics.map((d, i) => <li key={i}>{d.message}</li>)}
              </ul>
            </>
          ) : (
            failure.kind === 'infeasible' && <p className="text-sm text-red-700">{failure.message}</p>
          )}
        </div>
      </div>
      {failure.kind !== 'infeasible' && failure.kind !== 'needsCpsat' && (
        <button
          type="button"
          disabled={busy}
          onClick={onTryAgain}
          className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-800 transition hover:bg-red-100 disabled:opacity-50 cursor-pointer"
        >
          {WORDS.tryAgain}
        </button>
      )}
    </div>
  )
}

export default GenerateFailurePanel
