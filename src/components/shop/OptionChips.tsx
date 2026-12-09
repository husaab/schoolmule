'use client'

// The office's way to choose a combination by its options (slice 6), for the
// counter's picker and the swap dialog: a row of chips per option. A choice
// that can't go anywhere with the others is greyed but still tappable (the
// choices in its way are cleared); one that can't go anywhere at all is off,
// struck through when sold out.

import React from 'react'
import { colourSwatch, optionKind, type ChoiceState, type Choices } from '@/lib/shopOptions'

export default function OptionChips({
  options,
  choices,
  state,
  onPick,
  idPrefix,
  disabled = false,
}: {
  options: { name: string; values: string[] }[]
  choices: Choices
  state: (index: number, value: string) => ChoiceState
  onPick: (index: number, value: string) => void
  /** Makes each row's label unique on the page. */
  idPrefix: string
  disabled?: boolean
}) {
  return (
    <div className="space-y-2">
      {options.map((o, i) => {
        const labelId = `${idPrefix}-${i}`
        const colours = optionKind(o.name) === 'colour'
        return (
          <div key={`${o.name}-${i}`} className="flex flex-wrap items-center gap-1.5">
            {o.name && <span id={labelId} className="w-full text-[11px] font-semibold uppercase tracking-wider text-slate-500 sm:w-auto sm:min-w-[4.5rem]">{o.name}</span>}
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby={o.name ? labelId : undefined} aria-label={o.name ? undefined : `Option ${i + 1}`}>
              {o.values.map((value) => {
                const on = choices[i] === value
                const st = state(i, value)
                const off = !st.reachable && !on
                const dim = !on && !st.open
                const swatch = colours ? colourSwatch(value) : null
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={disabled || off}
                    onClick={() => onPick(i, value)}
                    className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed motion-reduce:transition-none ${
                      on
                        ? 'border-cyan-500 bg-cyan-50 text-cyan-900 ring-1 ring-cyan-400'
                        : off
                          ? `border-dashed border-slate-200 bg-slate-50 text-slate-400 ${st.soldOut ? 'line-through' : ''}`
                          : dim
                            ? `border-dashed border-slate-300 bg-white text-slate-400 hover:border-cyan-300 ${st.soldOut ? 'line-through' : ''}`
                            : 'border-slate-200 bg-white text-slate-800 hover:border-cyan-300 hover:bg-cyan-50/40'
                    }`}
                  >
                    {swatch && <span aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-inset ring-slate-300 ${dim || off ? 'opacity-40' : ''}`} style={{ backgroundColor: swatch }} />}
                    {value}
                    {st.soldOut && !on && <span className="sr-only"> (sold out)</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
