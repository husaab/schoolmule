'use client'
// The line above a class's report card or progress report comments: how far
// along they are, for which term, and the buttons for all of them. Comments
// save by themselves, so Save all shows only while something is waiting.

import type { ReactNode } from 'react'
import { headerButton } from '@/components/shell/PageHeader'

interface CommentsToolbarProps {
  completed: number
  total: number
  /** The class's own term: the comments are always for it. */
  term?: string | null
  unsaved: number
  saving: boolean
  onSaveAll: () => void
  readOnly?: boolean
  /** Other buttons, e.g. Standard comments. */
  children?: ReactNode
}

export default function CommentsToolbar({ completed, total, term, unsaved, saving, onSaveAll, readOnly = false, children }: CommentsToolbarProps) {
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0
  return (
    <div className="mb-3 flex min-h-9 flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex items-center gap-3 text-sm text-slate-600">
        <span>
          <strong className="font-semibold tabular-nums text-slate-900">{completed} of {total}</strong> done{term && ` for ${term}`}
        </span>
        <span role="progressbar" aria-label="Comments done" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-1.5 w-32 overflow-hidden rounded-full bg-fill">
          <span className="block h-full rounded-full bg-accent transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
        </span>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {children}
        {!readOnly && unsaved > 0 && (
          <button type="button" onClick={onSaveAll} disabled={saving} className={headerButton}>
            {saving ? 'Saving…' : `Save all (${unsaved})`}
          </button>
        )}
      </div>
    </div>
  )
}
