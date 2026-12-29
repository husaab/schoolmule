'use client'

// Students who were already here and get (or got) missing details from the
// lists: how many, and on a press who and what.

import { useId, useState } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { fieldLabel, fillName } from '@/lib/listImport'
import type { ImportFill } from '@/services/types/listImport'

interface Props {
  /** "12 students get missing details filled in". */
  line: string
  /** The first 200 of them. */
  fills: ImportFill[]
  total: number
}

export default function FillsList({ line, fills, total }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  if (!fills.length) return <p className="text-sm text-slate-700">{line}</p>
  return (
    <div className="max-w-2xl text-sm">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded text-left font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {line}
        <ChevronDownIcon className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={id} role="region" aria-label={line} tabIndex={0} className="mt-2 max-h-80 overflow-y-auto border-y border-line focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <ul className="divide-y divide-line">
            {fills.map((fill) => (
              <li key={`${fill.sheetId}-${fill.row}`} className="flex flex-wrap gap-x-3 py-2">
                <span className="min-w-0 break-words font-medium text-slate-900">{fillName(fill)}</span>
                <span className="text-slate-600">{fill.fields.map((f) => fieldLabel('students', f)).join(', ')}</span>
              </li>
            ))}
          </ul>
          {total > fills.length && <p className="border-t border-line py-2 text-slate-600">and {(total - fills.length).toLocaleString('en-CA')} more</p>}
        </div>
      )}
    </div>
  )
}
