'use client'
// Rules check: nothing double-booked, every Must kept, each Prefer kept or missed (from the option's
// metrics, as built), and the Prefer misses that hand moves added since.

import { AlertTriangle, Check } from 'lucide-react'
import { rulesCheck } from '@/lib/timetable/result'
import type { TimetableSetup } from '@/lib/timetable/types'
import { RULES_CHECK, type TemplateCopy } from '../copy'

const DOT = 'flex size-[22px] flex-none items-center justify-center rounded-full'

function Mark({ ok }: { ok: boolean }) {
  return ok ? (
    <span className={`${DOT} bg-cyan-100 text-cyan-800`}><Check className="size-3.5" strokeWidth={2.5} aria-hidden /></span>
  ) : (
    <span className={`${DOT} bg-amber-100 text-amber-900`}><AlertTriangle className="size-3.5" strokeWidth={2.2} aria-hidden /></span>
  )
}

export default function RulesCheckPanel({
  setup, metrics, copy, warnings, moved,
}: {
  setup: TimetableSetup
  metrics: unknown
  copy: TemplateCopy
  /** What each Prefer-breaking hand move said. */
  warnings: string[]
  /** Lessons were moved by hand since the build. */
  moved: boolean
}) {
  const items = rulesCheck(setup, metrics)
  const label = (status: (typeof items)[number]['status'], missed: number) =>
    status === 'must' ? RULES_CHECK.must : status === 'kept' ? RULES_CHECK.kept : status === 'missed' ? RULES_CHECK.missed(missed) : RULES_CHECK.prefer
  return (
    <section aria-labelledby="tt-rules-check" className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-[18px] print:hidden">
      <h2 id="tt-rules-check" className="font-display text-lg font-semibold">{RULES_CHECK.title}</h2>
      <ul className="flex flex-col gap-2.5">
        <li className="flex items-start gap-2.5 text-sm leading-snug">
          <Mark ok />
          <span className="flex flex-col"><span>{RULES_CHECK.clash(copy.one)}</span><span className="text-xs text-slate-500">{RULES_CHECK.must}</span></span>
        </li>
        {items.map((r) => (
          <li key={r.id} className="flex items-start gap-2.5 text-sm leading-snug">
            <Mark ok={r.status !== 'missed'} />
            <span className="flex flex-col"><span>{r.text}</span><span className="text-xs text-slate-500">{label(r.status, r.missed)}</span></span>
          </li>
        ))}
      </ul>
      {warnings.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line pt-2.5">
          <h3 className="text-sm font-medium text-slate-700">{RULES_CHECK.moves}</h3>
          <ul className="flex flex-col gap-2">
            {warnings.map((w, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm leading-snug text-amber-900">
                <Mark ok={false} />
                <span>{w}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {moved && setup.rules.some((r) => r.strength === 'prefer') && <p className="text-xs leading-normal text-slate-500">{RULES_CHECK.asBuilt}</p>}
    </section>
  )
}
