'use client'
// A row of choices that narrow a list (All, JK, SK, Gr 1…): one is always on.
// On a phone it runs edge to edge and scrolls sideways.

export interface FilterChip {
  /** '' is "All". */
  value: string
  label: string
  /** How many it leaves. */
  count?: number
  /** Read out instead of the label ("Grade 5, 4 classes"). */
  name?: string
}

interface FilterChipsProps {
  /** Read out for the row: "Grade". */
  label: string
  options: FilterChip[]
  value: string
  onChange: (value: string) => void
  className?: string
}

/** One chip, for a lone on/off filter that sits in the same bar. */
export const chipClass = (on: boolean): string =>
  `inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent lg:h-8 ${
    on ? 'bg-accent-soft font-medium text-slate-900' : 'text-slate-600 hover:bg-fill hover:text-slate-900'
  }`

export default function FilterChips({ label, options, value, onChange, className = '' }: FilterChipsProps) {
  return (
    <div role="group" aria-label={label} className={`-mx-4 flex min-w-0 max-w-[calc(100%+2rem)] gap-0.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:max-w-full sm:px-0 [&::-webkit-scrollbar]:hidden ${className}`}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button key={o.value || 'all'} type="button" aria-pressed={on} aria-label={o.name} onClick={() => onChange(o.value)} className={chipClass(on)}>
            {o.label}
            {o.count != null && <span className={`text-xs tabular-nums ${on ? 'text-slate-600' : 'text-slate-500'}`}>{o.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
