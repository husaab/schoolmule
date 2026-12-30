'use client'

// Rows of the files with something wrong: which file, which row, and why.

import { useState, type ReactNode } from 'react'
import { PROBLEMS_LISTED, problemText, sheetTitle } from '@/lib/listImport'
import type { ImportProblem, ImportSheet } from '@/services/types/listImport'
import Said from './Said'

interface Props {
  /** For a link to this list. */
  id?: string
  title: string
  /** How many there are in all: more than are listed, or none of them, when the server sent only the first ones. */
  count: number
  /** There can be more: not all of them could be counted. */
  atLeast?: boolean
  problems: ImportProblem[]
  sheets: ImportSheet[]
  /** From an import that is in, which kept the first ones only: how many of `count` these are. */
  kept?: number
  /** How many to draw before "Show more". */
  few?: number
  /** What it means and what to do about it. */
  children?: ReactNode
}

export default function ProblemList({ id, title, count, atLeast = false, problems, sheets, kept, few = 25, children }: Props) {
  const [all, setAll] = useState(false)
  const shown = all ? problems : problems.slice(0, few)

  return (
    <section id={id} tabIndex={id ? -1 : undefined} aria-label={title} className="mt-10 scroll-mt-24 focus:outline-none">
      <h3 className="font-display text-lg font-semibold text-slate-900">{title} ({count.toLocaleString('en-CA')}{atLeast && '+'})</h3>
      <div className="max-w-[68ch] space-y-1 break-words text-sm text-slate-600">
        {children}
        {kept !== undefined && problems.length > 0 && count > kept && <p>We kept the first {kept.toLocaleString('en-CA')} of these.</p>}
        {!problems.length && (
          <p>
            {kept === undefined
              ? `Only the first ${PROBLEMS_LISTED} lines are shown on this page, and none of these are among them. Fix some of the others and check again to see them.`
              : `We kept the first ${PROBLEMS_LISTED} lines of this import, and none of these are among them.`}
          </p>
        )}
      </div>
      {problems.length > 0 && <ul className="mt-3 border-t border-line">
        {shown.map((problem, i) => {
          const sheet = sheets.find((s) => s.sheetId === problem.sheetId)
          return (
            <li key={`${problem.sheetId}-${problem.row}-${problem.code}-${i}`} className="flex flex-wrap gap-x-3 gap-y-0.5 border-b border-line py-2.5 text-sm">
              <span className="w-20 shrink-0 font-medium tabular-nums text-slate-900">{problem.row === null ? 'All rows' : `Row ${problem.row}`}</span>
              <span className="min-w-0 flex-1 basis-72 break-words text-slate-700">
                {problem.name && <><bdi className="font-medium text-slate-900">{problem.name}</bdi> · </>}
                <Said>{problemText(problem, sheet?.kind ?? 'unknown')}</Said>
              </span>
              {sheet && <span className="min-w-0 break-words text-slate-500">{sheetTitle(sheet, sheets)}</span>}
            </li>
          )
        })}
      </ul>}
      {shown.length < problems.length && (
        <button type="button" onClick={() => setAll(true)} className="mt-2 cursor-pointer rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          Show {(problems.length - shown.length).toLocaleString('en-CA')} more
        </button>
      )}
    </section>
  )
}
