'use client'
// What the read assumed without a rule to show it on, and what it couldn't use. Nothing is dropped silently.

import type { ReadResult, TimetableSetup } from '@/lib/timetable/types'
import { NOTES } from '../copy'

export default function NotesPanel({ readResult, setup }: { readResult: ReadResult | null; setup: TimetableSetup }) {
  if (!readResult) return null
  const assumed = readResult.assumptions.filter((a) => !a.ruleId || !setup.rules.some((r) => r.id === a.ruleId))
  const unhandled = readResult.unhandled
  if (!assumed.length && !unhandled.length) return null
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5">
      {assumed.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-slate-900">{NOTES.assumed}</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-snug text-slate-700">
            {assumed.map((a, i) => <li key={i}>{a.text}</li>)}
          </ul>
        </div>
      )}
      {unhandled.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-semibold text-slate-900">{NOTES.unhandled}</h2>
          <ul className="flex flex-col gap-2.5">
            {unhandled.map((u, i) => (
              <li key={i} className="flex flex-col gap-0.5 text-sm leading-snug">
                <span className="text-slate-900">{NOTES.quote(u.quote)}</span>
                <span className="text-[13px] text-slate-500">{u.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
