'use client'

// Step 2, Check: what would come in, what is here already, and the rows that
// can't come in and why.

import { useState } from 'react'
import { headerButton, headerPrimary, PAGE_LEAD } from '@/components/shell/PageHeader'
import { BLOCKING_CODES, IMPORT_KINDS, importBlocker, kindLabel, problemText, problemsLeft, sheetTitle } from '@/lib/listImport'
import type { ImportCheck, ImportSheet } from '@/services/types/listImport'
import StepTitle from './StepTitle'

const FEW = 25
const number = (n: number) => n.toLocaleString('en-CA')
const cell = 'px-3 py-2.5 text-right tabular-nums'

interface Props {
  sheets: ImportSheet[]
  check: ImportCheck
  applying: boolean
  error: string | null
  onBack: () => void
  onApply: (fillBlanks: boolean) => void
}

export default function CheckStep({ sheets, check, applying, error, onBack, onApply }: Props) {
  const [fillBlanks, setFillBlanks] = useState(false)
  const [all, setAll] = useState(false)
  const { counts, problems } = check
  const kinds = IMPORT_KINDS.filter((k) => sheets.some((s) => s.kind === k))
  const blocker = importBlocker(check, fillBlanks, sheets)
  const shown = all ? problems : problems.slice(0, FEW)
  const more = problemsLeft(check, shown.length)
  const blocked = problems.some((p) => (BLOCKING_CODES as readonly string[]).includes(p.code))

  return (
    <>
      <StepTitle take>Check</StepTitle>
      <p className={`${PAGE_LEAD} mt-1`}>This is what comes in. Nothing is saved to your school yet.</p>

      <table className="w-full max-w-2xl text-sm">
        <thead className="border-b border-line text-xs text-slate-500">
          <tr>
            <td className="py-2" />
            <th scope="col" className="px-3 py-2 text-right font-medium">New</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Already here</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Can’t come in</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-b border-line">
          {kinds.map((kind) => {
            const { create, already, problems: wrong } = counts[kind]
            return (
              <tr key={kind}>
                <th scope="row" className="py-2.5 text-left font-medium text-slate-900">{kindLabel(kind)}</th>
                <td className={`${cell} font-semibold text-slate-900`}>{number(create)}</td>
                <td className={`${cell} text-slate-600`}>{number(already)}</td>
                <td className={`${cell} ${wrong ? 'font-semibold text-amber-800' : 'text-slate-600'}`}>{number(wrong)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-2 max-w-[68ch] text-sm text-slate-600">Anyone or anything already here is left as it is.</p>

      {counts.students.already > 0 && (
        <label className="mt-5 flex max-w-2xl cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            checked={fillBlanks}
            disabled={applying}
            onChange={(e) => setFillBlanks(e.target.checked)}
            className="h-5 w-5 shrink-0 cursor-pointer accent-accent"
          />
          <span>
            <span className="block font-medium text-slate-900">Fill in blanks on students who are already here</span>
            <span className="block text-slate-600">Adds what is missing, like a birthday or a parent’s phone. Never changes what is there.</span>
          </span>
        </label>
      )}

      {error && <p role="alert" className="mt-6 max-w-2xl rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" disabled={applying} onClick={onBack} className={headerButton}>Back to what we found</button>
        <button type="button" disabled={applying || blocker !== null} onClick={() => onApply(fillBlanks)} aria-describedby={blocker ? 'import-blocker' : undefined} className={headerPrimary}>
          {applying ? 'Bringing them in…' : 'Bring them in'}
        </button>
        {applying
          ? <p role="status" className="text-sm text-slate-600">This can take a minute. Keep this page open.</p>
          : blocker && <p id="import-blocker" className="min-w-0 text-sm text-slate-600">{blocker}</p>}
      </div>

      {problems.length > 0 && (
        <section aria-labelledby="import-problems" className="mt-10">
          <h3 id="import-problems" className="font-display text-lg font-semibold text-slate-900">{blocked ? 'What needs fixing' : 'Rows that can’t come in'}</h3>
          <p className="max-w-[68ch] text-sm text-slate-600">
            {blocked
              ? 'Nothing can come in until this is fixed.'
              : 'These are left out and the rest still come in. Fix them in your file and bring it in again later: whoever is already here isn’t added twice.'}
          </p>
          <ul className="mt-3 border-t border-line">
            {shown.map((problem, i) => {
              const sheet = sheets.find((s) => s.sheetId === problem.sheetId)
              return (
                <li key={`${problem.sheetId}-${problem.row}-${problem.code}-${i}`} className="flex flex-wrap gap-x-3 gap-y-0.5 border-b border-line py-2.5 text-sm">
                  <span className="w-20 shrink-0 font-medium tabular-nums text-slate-900">{problem.row === null ? 'All rows' : `Row ${problem.row}`}</span>
                  <span className="min-w-0 flex-1 basis-72 break-words text-slate-700">{problemText(problem, sheet?.kind ?? 'unknown')}</span>
                  {sheets.length > 1 && sheet && <span className="min-w-0 break-words text-slate-500">{sheetTitle(sheet, sheets)}</span>}
                </li>
              )
            })}
          </ul>
          {more > 0 && (
            <p className="mt-2 text-sm text-slate-600">
              and {number(more)} more
              {shown.length < problems.length && (
                <button type="button" onClick={() => setAll(true)} className="ml-3 cursor-pointer rounded font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  {problemsLeft(check, problems.length) ? `Show the first ${problems.length}` : 'Show them all'}
                </button>
              )}
            </p>
          )}
        </section>
      )}
    </>
  )
}
