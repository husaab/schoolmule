'use client'

// Rows of the files with something wrong: which file, which row, and why.

import { useState, type ReactNode } from 'react'
import { problemText, sheetTitle } from '@/lib/listImport'
import type { ImportProblem, ImportSheet } from '@/services/types/listImport'

const FEW = 25

interface Props {
  title: string
  problems: ImportProblem[]
  /** Rows the server counted but didn't list. */
  unlisted?: number
  sheets: ImportSheet[]
  /** What it means and what to do about it. */
  children?: ReactNode
}

export default function ProblemList({ title, problems, unlisted = 0, sheets, children }: Props) {
  const [all, setAll] = useState(false)
  const shown = all ? problems : problems.slice(0, FEW)
  const hidden = problems.length - shown.length
  const more = hidden + unlisted

  return (
    <section aria-label={title} className="mt-10">
      <h3 className="font-display text-lg font-semibold text-slate-900">{title}</h3>
      <div className="max-w-[68ch] space-y-1 text-sm text-slate-600">{children}</div>
      {problems.length > 0 && (
        <ul className="mt-3 border-t border-line">
          {shown.map((problem, i) => {
            const sheet = sheets.find((s) => s.sheetId === problem.sheetId)
            return (
              <li key={`${problem.sheetId}-${problem.row}-${problem.code}-${i}`} className="flex flex-wrap gap-x-3 gap-y-0.5 border-b border-line py-2.5 text-sm">
                <span className="w-20 shrink-0 font-medium tabular-nums text-slate-900">{problem.row === null ? 'All rows' : `Row ${problem.row}`}</span>
                <span className="min-w-0 flex-1 basis-72 break-words text-slate-700">{problemText(problem, sheet?.kind ?? 'unknown')}</span>
                {sheet && <span className="min-w-0 break-words text-slate-500">{sheetTitle(sheet, sheets)}</span>}
              </li>
            )
          })}
        </ul>
      )}
      {more > 0 && (
        <p className="mt-2 text-sm text-slate-600">
          and {more.toLocaleString('en-CA')} more
          {hidden > 0 && (
            <button type="button" onClick={() => setAll(true)} className="ml-3 cursor-pointer rounded font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              {unlisted ? `Show the first ${problems.length}` : 'Show them all'}
            </button>
          )}
        </p>
      )}
    </section>
  )
}
