'use client'

// "My threads / Whole school" for someone who sees every conversation
// (lib/inboxScope.ts decides who has it and where it opens).

import React from 'react'
import type { InboxScope } from '@/lib/inboxScope'

const OPTIONS: { value: InboxScope; label: string }[] = [
  { value: 'mine', label: 'My threads' },
  { value: 'school', label: 'Whole school' },
]

const InboxScopeSwitch: React.FC<{ value: InboxScope; onChange: (next: InboxScope) => void }> = ({ value, onChange }) => (
  <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1" role="tablist" aria-label="Which conversations">
    {OPTIONS.map((o) => {
      const active = o.value === value
      return (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(o.value)}
          className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            active ? 'bg-gradient-to-r from-cyan-50 to-teal-50 text-cyan-700 ring-1 ring-cyan-100' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
          }`}
        >
          {o.label}
        </button>
      )
    })}
  </div>
)

export default InboxScopeSwitch
