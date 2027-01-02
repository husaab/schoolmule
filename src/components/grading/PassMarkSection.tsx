'use client'
// What prints instead of a mark: below a pass, and with no marks yet. And how
// exact a percentage on a report card is.

import { LIMITS, type GradingProblem, type SchoolGrading } from '@/reportkit/grading'
import { percentShown, percentTyped, problemsAt } from '@/lib/gradingPage'
import { GradingSection, Problems, gradingInput, gradingSelect } from './parts'

export default function PassMarkSection({ draft, problems, onChange }: { draft: SchoolGrading; problems: GradingProblem[]; onChange: (next: SchoolGrading) => void }) {
  const { below } = draft
  const setBelow = (patch: Partial<SchoolGrading['below']>) => onChange({ ...draft, below: { ...below, ...patch } })
  return (
    <GradingSection id="pass" title="Pass mark and blanks">
      <div className="space-y-4 text-sm text-slate-700">
        <div>
          <label className="flex cursor-pointer items-center gap-2.5 font-medium text-slate-900">
            <input type="checkbox" checked={below.enabled} onChange={(e) => setBelow({ enabled: e.target.checked })} className="h-4 w-4 cursor-pointer accent-cyan-600" />
            Marks below a pass show a code
          </label>
          {below.enabled && (
            <div className="mt-2 flex flex-wrap items-center gap-2 pl-6.5">
              Below
              <span className="relative inline-block w-20">
                <input value={percentShown(below.threshold)} inputMode="numeric" aria-label="Pass mark, percent" onChange={(e) => setBelow({ threshold: percentTyped(e.target.value) })} className={`${gradingInput} pr-7 tabular-nums`} />
                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-slate-400">%</span>
              </span>
              show
              <input value={below.text} maxLength={LIMITS.letter} aria-label="What a mark below the pass mark shows" onChange={(e) => setBelow({ text: e.target.value })} className={`${gradingInput} !w-24 font-semibold`} />
              <span className="text-slate-500">This looks at the exact mark: 49.6 is below 50.</span>
            </div>
          )}
          <Problems messages={problemsAt(problems, 'below')} />
        </div>
        <label className="flex flex-wrap items-center gap-2">
          A subject with no marks yet shows
          <input value={draft.noMark} maxLength={LIMITS.letter} onChange={(e) => onChange({ ...draft, noMark: e.target.value })} className={`${gradingInput} !w-24 font-semibold`} />
          on report cards
        </label>
        <Problems messages={problemsAt(problems, 'noMark')} />
        <label className="flex flex-wrap items-center gap-2">
          Percentages on report cards are
          <select value={draft.decimals} onChange={(e) => onChange({ ...draft, decimals: e.target.value === '0' ? 0 : 1 })} className={`${gradingSelect} !w-auto`}>
            <option value={1}>exact to one decimal (82.4%)</option>
            <option value={0}>whole numbers (82%)</option>
          </select>
        </label>
      </div>
    </GradingSection>
  )
}
