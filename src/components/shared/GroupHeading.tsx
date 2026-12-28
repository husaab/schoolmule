'use client'
// The quiet heading over a group that opens and closes (a grade's classes, a
// settings card's list): its name, how many, and a chevron.

import type { ReactNode } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'

interface GroupHeadingProps {
  label: ReactNode
  /** "4 classes", "12 enrolled". */
  count?: ReactNode
  collapsed: boolean
  onToggle: () => void
  /** Extra room at the sides, e.g. inside a card. */
  className?: string
}

export default function GroupHeading({ label, count, collapsed, onToggle, className = '' }: GroupHeadingProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!collapsed}
      className={`group flex min-h-11 w-full cursor-pointer select-none items-center gap-2 text-left focus:outline-none focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${className}`}
    >
      <span className="font-display text-base font-semibold text-slate-900">{label}</span>
      {count != null && <span className="text-sm text-slate-500">{count}</span>}
      <ChevronDownIcon
        className={`ml-auto h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-hover:text-slate-900 motion-reduce:transition-none ${collapsed ? '-rotate-90' : ''}`}
        aria-hidden="true"
      />
    </button>
  )
}
