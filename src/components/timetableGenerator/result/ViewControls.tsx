'use client'
// By class, by teacher or by room (in the template's words), and which one.

import Segmented from '@/components/shared/Segmented'
import type { TemplateCopy } from '../copy'
import { RESULT } from '../copy'

export type GridView = 'class' | 'teacher' | 'room'

export function ViewSwitch({ view, copy, onChange }: { view: GridView; copy: TemplateCopy; onChange: (view: GridView) => void }) {
  return (
    <Segmented
      label={RESULT.viewBy}
      value={view}
      onChange={onChange}
      className="print:hidden"
      options={[
        { id: 'class', label: copy.labels.groups },
        { id: 'teacher', label: copy.labels.people },
        { id: 'room', label: copy.labels.places },
      ]}
    />
  )
}

export function PickChips({
  choices, value, onChange, label,
}: {
  choices: { id: string; name: string }[]
  value: string | null
  onChange: (id: string) => void
  label: string
}) {
  if (choices.length < 2) return null
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5 print:hidden">
      {choices.map((c) => {
        const on = c.id === value
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(c.id)}
            className={`min-h-[38px] cursor-pointer rounded-full border px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 ${
              on ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
            }`}
          >
            {c.name || '…'}
          </button>
        )
      })}
    </div>
  )
}
