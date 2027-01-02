'use client'
// Nothing fits: what doesn't fit, with its numbers as two bars (lessons needed against periods free),
// and fixes the backend checked before showing them. "Use this fix" changes the setup and builds;
// "Say it differently" goes back to Check with the cursor in the Change box. A try that doesn't fit
// never counts. On the free page only, the closest week (ClosestTimetable) can show under the causes.

import type { ReactNode } from 'react'
import { causeBars } from '@/lib/timetable/nothingFits'
import type { Explanation, Fix } from '@/lib/timetable/flow'
import type { TimetableSetup } from '@/lib/timetable/types'
import { NOTHING_FITS, thingOf, type TemplateCopy } from './copy'
import FlowBar, { BTN_OUTLINE, BTN_PRIMARY, BTN_SECONDARY } from './FlowBar'
import { BODY_FONT } from './check/ui'

export interface NothingFitsProps {
  setup: TimetableSetup
  /** The template's words: the bars say "Activities needed" for a camp, not "Lessons". */
  copy: TemplateCopy
  mode: 'public' | 'app'
  explanation?: Explanation
  /** The backend's own words, when it gave no explanation. */
  message?: string
  /** The change in words that led here, if it was one. */
  instruction?: string
  runsLeft?: number
  schoolName?: string
  /** The fix being tried. */
  busyFix?: string | null
  /** Any build is running (Try again too): no fix can start until it ends. */
  building?: boolean
  /** Said under the fixes, such as "That fix doesn't fit your setup any more". */
  error?: string | null
  onUseFix: (fix: Fix) => void
  onSayDifferently: () => void
  /** Puts the setup back as it was before the change in words. */
  onUndoChange?: () => void
  /** The closest timetable, with what it leaves out (ClosestTimetable). Free page only: never shown inside SchoolMule. */
  closest?: ReactNode
}

export default function NothingFits({
  setup, copy, mode, explanation, message, instruction, runsLeft, schoolName, busyFix = null, building = false, error, onUseFix, onSayDifferently,
  onUndoChange, closest,
}: NothingFitsProps) {
  const thing = thingOf(setup.template)
  const causes = explanation?.causes ?? []
  const fixes = explanation?.fixes ?? []
  const busy = busyFix !== null || building

  return (
    <div className={`${BODY_FONT} flex flex-col gap-6 text-slate-900`}>
      <FlowBar school={schoolName} runsLeft={mode === 'public' ? runsLeft : undefined} still={mode === 'public'} />

      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-[34px]">
          {instruction ? NOTHING_FITS.titleChange(thing) : NOTHING_FITS.title(thing)}
        </h1>
        {instruction && <p className="text-base text-slate-600">{NOTHING_FITS.yourChange(instruction)}</p>}
        {mode === 'public' && <p className="text-[15px] font-medium text-cyan-800">{NOTHING_FITS.free}</p>}
      </div>

      <section aria-labelledby="tt-causes" className="flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-5 sm:p-6">
        <h2 id="tt-causes" className="font-display text-xl font-semibold">
          {causes.length ? NOTHING_FITS.causes(causes.length) : NOTHING_FITS.noCauses}
        </h2>
        {!causes.length && message && <p className="text-[15px] leading-relaxed text-slate-700">{message}</p>}
        {causes.map((c, i) => {
          const bars = causeBars(c.numbers, { lessons: copy.lesson.many, slots: copy.slots })
          return (
            <div key={i} className="flex flex-col gap-3">
              <p className="text-[15px] leading-relaxed text-slate-800">{c.text}</p>
              {bars.length > 0 && (
                <dl className="flex flex-col gap-2.5">
                  {bars.map((b) => (
                    <div key={b.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                      <dt className="text-sm text-slate-700">{b.label}</dt>
                      <dd className="text-sm font-semibold tabular-nums">{b.value}</dd>
                      <div className="col-span-2 h-3 rounded-full bg-white" aria-hidden>
                        <div
                          className={`h-3 rounded-full ${b.tone === 'need' ? 'bg-amber-500' : 'bg-cyan-700'}`}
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
        {mode !== 'app' && closest}
      </section>

      <section aria-labelledby="tt-fixes" className="flex flex-col gap-3">
        <h2 id="tt-fixes" className="font-display text-xl font-semibold">{NOTHING_FITS.fixes}</h2>
        {fixes.length === 0 && <p className="text-[15px] text-slate-600">{NOTHING_FITS.noFixes}</p>}
        <ul className="flex flex-col gap-3">
          {fixes.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4 sm:p-5">
              <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1">
                <span className="font-display text-[17px] font-semibold">{f.title}</span>
                {f.detail && <span className="text-sm leading-normal text-slate-600">{f.detail}</span>}
              </div>
              <button type="button" disabled={busy} onClick={() => onUseFix(f)} className={BTN_PRIMARY}>
                {busyFix === f.id ? NOTHING_FITS.usingFix : NOTHING_FITS.useFix}
              </button>
            </li>
          ))}
        </ul>
        <div aria-live="polite">{error && <p role="alert" className="text-sm text-rose-700">{error}</p>}</div>
        {fixes.length > 0 && mode === 'public' && <p className="text-[13px] leading-normal text-slate-500">{NOTHING_FITS.fixNote(thing)}</p>}
      </section>

      <section className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-5">
        <h2 className="font-display text-lg font-semibold">{NOTHING_FITS.differentTitle}</h2>
        <p className="text-[15px] leading-normal text-slate-600">{NOTHING_FITS.differentText}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={onSayDifferently} className={BTN_OUTLINE}>{NOTHING_FITS.different}</button>
          {instruction && onUndoChange && (
            <button type="button" disabled={busy} onClick={onUndoChange} className={BTN_SECONDARY}>{NOTHING_FITS.undo}</button>
          )}
        </div>
      </section>
    </div>
  )
}
