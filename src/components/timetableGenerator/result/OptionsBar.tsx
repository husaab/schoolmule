'use client'
// Up to 3 options, each named by what it is best at, with one line of metrics.

import { optionMeta } from '@/lib/timetable/result'
import type { FlowOption } from '@/lib/timetable/flow'
import { RESULT } from '../copy'

export default function OptionsBar({
  options, selected, onSelect, disabled = false,
}: {
  options: FlowOption[]
  selected: number
  onSelect: (index: number) => void
  disabled?: boolean
}) {
  if (options.length < 2) return null
  return (
    <div role="group" aria-label={RESULT.options} className="flex flex-wrap gap-3 print:hidden">
      {options.map((o, i) => {
        const on = o.index === selected
        const meta = optionMeta(o)
        return (
          <button
            key={o.index}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onSelect(o.index)}
            className={`flex min-w-0 flex-[1_1_240px] cursor-pointer flex-col items-start gap-1 rounded-[14px] border-2 bg-white px-4 py-3.5 text-left transition-[border-color,box-shadow] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-wait ${
              on ? 'border-accent shadow-[0_6px_18px_rgba(14,116,144,0.12)]' : 'border-line hover:border-slate-300'
            }`}
          >
            <span className="text-[13px] font-medium text-slate-600">{RESULT.option(i + 1)}</span>
            {o.title && <span className="font-display text-[17px] font-semibold text-slate-900">{o.title}</span>}
            {meta && <span className="text-[13px] leading-snug text-slate-600">{meta}</span>}
          </button>
        )
      })}
    </div>
  )
}
