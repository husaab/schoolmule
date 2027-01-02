'use client'
// How a course's mark is made up: a percent for each part, together 100.

import { COURSE_PARTS, recipeProblem, recipeTotal, readRecipe, type CourseDraft } from '@/lib/courses'
import { inputClass } from '@/components/shared/modalKit'

interface RecipeFieldsProps {
  value: CourseDraft['recipe']
  onChange: (recipe: CourseDraft['recipe']) => void
  /** Said under the heading, e.g. that the Ministry sets this one. */
  note?: string
}

export default function RecipeFields({ value, onChange, note }: RecipeFieldsProps) {
  const recipe = readRecipe(value)
  const problem = recipeProblem(recipe)
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-slate-900">How the mark is made up</legend>
      {note && <p className="mt-0.5 text-sm text-slate-500">{note}</p>}
      <div className="mt-3 divide-y divide-line rounded-xl border border-slate-200">
        {COURSE_PARTS.map(({ part, label }) => (
          <label key={part} className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm text-slate-700">
            {label}
            <span className="relative w-24 shrink-0">
              <input
                inputMode="decimal"
                value={value[part]}
                placeholder="0"
                onChange={(e) => onChange({ ...value, [part]: e.target.value })}
                className={`${inputClass} !py-1.5 !pr-8 text-right tabular-nums`}
              />
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-500">%</span>
            </span>
          </label>
        ))}
        <p className={`flex justify-between gap-3 px-3.5 py-2 text-sm font-medium ${problem ? 'text-amber-800' : 'text-slate-900'}`} aria-live="polite">
          <span>{problem ?? 'Total'}</span>
          <span className="pr-3 tabular-nums">{Number.isFinite(recipeTotal(recipe)) ? `${recipeTotal(recipe)}%` : ''}</span>
        </p>
      </div>
    </fieldset>
  )
}
