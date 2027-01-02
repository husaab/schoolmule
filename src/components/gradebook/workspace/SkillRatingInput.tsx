'use client'
// What a JK or SK teacher gives one skill: a pick from the school's own
// ratings, or a percentage typed in. And the line that says what they mean.

import type { RatingTone } from '@/reportkit/grading'
import { isOffScale, typedRating, type SkillRatings } from '@/lib/skillRatings'

const control =
  'h-9 rounded-lg border border-slate-200 bg-white px-2 text-center text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-emerald-500'

export function SkillRatingInput({ value, ratings, name, onChange }: { value: string; ratings: SkillRatings; /** The skill. */ name: string; onChange: (value: string) => void }) {
  if (ratings === 'percent') {
    return (
      <span className="relative inline-block w-20 shrink-0">
        <input
          value={value}
          inputMode="numeric"
          aria-label={`${name}, percent`}
          placeholder="—"
          onChange={(e) => {
            const next = typedRating(e.target.value)
            if (next !== null) onChange(next)
          }}
          className={`${control} w-20 pr-6 tabular-nums`}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-sm text-slate-400" aria-hidden="true">%</span>
      </span>
    )
  }
  return (
    <select value={value} aria-label={name} onChange={(e) => onChange(e.target.value)} className={`${control} min-w-20 max-w-36 shrink-0 cursor-pointer`}>
      <option value="">—</option>
      {isOffScale(value, ratings) && <option value={value}>{value} (no longer used)</option>}
      {ratings.map((o) => <option key={o.value} value={o.value}>{o.value}</option>)}
    </select>
  )
}

const TONE: Record<RatingTone, string> = {
  strong: 'bg-emerald-50 text-emerald-700',
  steady: 'bg-cyan-50 text-cyan-700',
  starting: 'bg-blue-50 text-blue-700',
  concern: 'bg-amber-50 text-amber-700',
  unrated: 'bg-slate-100 text-slate-600',
}

export function SkillRatingLegend({ ratings }: { ratings: SkillRatings }) {
  return (
    <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-3">
      <div className="flex items-center gap-3">
        <span className="text-xs font-semibold text-slate-500">Scale</span>
        {ratings === 'percent' ? (
          <span className="text-xs text-slate-600">A whole number from 0 to 100 for each skill</span>
        ) : (
          <div className="flex flex-wrap gap-2 text-xs">
            {ratings.map((o) => (
              <span key={o.value} title={o.description} className={`rounded px-2 py-0.5 ${TONE[o.tone]}`}>
                <strong>{o.value}</strong> {o.label}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
