'use client'

// Step 2, Check: what would come in, what is here already, the rows that are
// left out, and the ones that come in without a value. The lists can only be
// brought in as they were checked: once they are changed, they are checked again.

import { useState } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { headerButton, headerPrimary, PAGE_LEAD } from '@/components/shell/PageHeader'
import { IMPORT_KINDS, PROBLEMS_LISTED, importBlocker, kindLabel, leftOutCount, problemAdvice, splitProblems, unlistedRows } from '@/lib/listImport'
import type { ImportCheck, ImportProblem, ImportSheet } from '@/services/types/listImport'
import ProblemList from './ProblemList'
import StepTitle from './StepTitle'

const number = (n: number) => n.toLocaleString('en-CA')
const cell = 'px-3 py-2.5 text-right tabular-nums'
const heading = 'px-3 py-2 text-right font-medium'

interface Props {
  sheets: ImportSheet[]
  check: ImportCheck
  /** The lists were changed after this check. */
  outdated: boolean
  busy: 'check' | 'apply' | null
  error: string | null
  onBack: () => void
  onCheck: () => void
  onApply: (fillBlanks: boolean) => void
}

export default function CheckStep({ sheets, check, outdated, busy, error, onBack, onCheck, onApply }: Props) {
  const [fillBlanks, setFillBlanks] = useState(false)
  const { counts, problems } = check
  const kinds = IMPORT_KINDS.filter((k) => sheets.some((s) => s.kind === k))
  const blocker = outdated ? null : importBlocker(check, fillBlanks, sheets)
  const { blocking, leftOut, withoutValue } = splitProblems(problems)
  const unlisted = unlistedRows(leftOutCount(check), leftOut)

  const advice = (list: ImportProblem[], rowsComeIn = false) => problemAdvice(list, sheets, rowsComeIn).map(({ text, goBack }) => (
    <p key={text}>
      {text}
      {goBack && (
        <>
          {' '}
          <button type="button" disabled={busy !== null} onClick={onBack} className="cursor-pointer rounded font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60">
            Back to what we found
          </button>
        </>
      )}
    </p>
  ))

  return (
    <>
      <StepTitle take>Check</StepTitle>
      <p className={`${PAGE_LEAD} mt-1`}>This is what comes in. Nothing is saved to your school yet.</p>

      <table className="w-full max-w-2xl text-sm">
        <thead className="border-b border-line text-xs text-slate-500">
          <tr>
            <td className="py-2" />
            <th scope="col" className={heading}>New</th>
            <th scope="col" className={heading}>Already here</th>
            <th scope="col" className={heading}>Left out</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-b border-line">
          {kinds.map((kind) => {
            const { create, already, problems: out } = counts[kind]
            return (
              <tr key={kind}>
                <th scope="row" className="py-2.5 text-left font-medium text-slate-900">{kindLabel(kind)}</th>
                <td className={`${cell} font-semibold text-slate-900`}>{number(create)}</td>
                <td className={`${cell} text-slate-600`}>{number(already)}</td>
                <td className={`${cell} ${out ? 'font-semibold text-amber-800' : 'text-slate-600'}`}>{number(out)}</td>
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
            disabled={busy !== null}
            onChange={(e) => setFillBlanks(e.target.checked)}
            className="h-5 w-5 shrink-0 cursor-pointer accent-accent"
          />
          <span>
            <span className="block font-medium text-slate-900">Fill in blanks on students who are already here</span>
            <span className="block text-slate-600">Adds what is missing, like a birthday or a parent’s phone. Never changes what is there.</span>
          </span>
        </label>
      )}

      {outdated && (
        <p role="alert" className="mt-6 flex max-w-2xl gap-2 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
          These lists were changed after this check. Check them again before you bring them in.
        </p>
      )}
      {error && <p role="alert" className="mt-6 max-w-2xl rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" disabled={busy !== null} onClick={onBack} className={headerButton}>Back to what we found</button>
        {outdated ? (
          <button type="button" disabled={busy !== null} onClick={onCheck} className={headerPrimary}>{busy === 'check' ? 'Checking…' : 'Check again'}</button>
        ) : (
          <button type="button" disabled={busy !== null || blocker !== null} onClick={() => onApply(fillBlanks)} aria-describedby={blocker ? 'import-blocker' : undefined} className={headerPrimary}>
            {busy === 'apply' ? 'Bringing them in…' : 'Bring them in'}
          </button>
        )}
        {busy === 'apply'
          ? <p role="status" className="text-sm text-slate-600">This can take a minute. Keep this page open.</p>
          : blocker && <p id="import-blocker" className="min-w-0 text-sm text-slate-600">{blocker}</p>}
      </div>

      {blocking.length > 0 && (
        <ProblemList title="What needs fixing first" problems={blocking} sheets={sheets}>
          <p>Nothing can come in until this is fixed.</p>
          {advice(blocking)}
        </ProblemList>
      )}
      {(leftOut.length > 0 || unlisted > 0) && (
        <ProblemList title="Left out" problems={leftOut} unlisted={unlisted} sheets={sheets}>
          <p>These rows don’t come in. The rest still do.</p>
          {advice(leftOut)}
        </ProblemList>
      )}
      {withoutValue.length > 0 && (
        <ProblemList title="Comes in without this value" problems={withoutValue} sheets={sheets}>
          <p>These rows come in. Only what is listed here is left blank.</p>
          {advice(withoutValue, true)}
        </ProblemList>
      )}
      {problems.length >= PROBLEMS_LISTED && (
        <p className="mt-4 text-sm text-slate-600">We list the first {PROBLEMS_LISTED}. Fix some of them and check again to see the rest.</p>
      )}
    </>
  )
}
