'use client'
// A choice between a few views of the same thing, all of them in sight
// (Today / Week, Cards / List, Active / Archived / Deleted).

interface SegmentedProps<T extends string> {
  /** Read out for the group. */
  label: string
  options: readonly { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
  disabled?: boolean
  className?: string
}

export default function Segmented<T extends string>({ label, options, value, onChange, disabled, className = '' }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={`inline-flex h-10 shrink-0 rounded-lg bg-fill p-0.5 text-sm lg:h-9 ${className}`}>
      {options.map((o) => {
        const on = o.id === value
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(o.id)}
            className={`flex-1 cursor-pointer whitespace-nowrap rounded-md px-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50 ${
              on ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
