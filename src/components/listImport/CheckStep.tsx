'use client'

// Step 2, Check: what would come in, who would open the whole school, who gets
// which class, what is here already (nothing about it changes), the rows that are left out, and the
// ones that come in without a value. The lists come in only as they were checked: once something changed,
// at the school or in the lists, they are checked again, in one press.

import Link from 'next/link'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { headerButton, headerPrimary, PAGE_LEAD } from '@/components/shell/PageHeader'
import { IMPORT_KINDS, importBlocker, kindLabel, problemAdvice, problemTotals, splitProblems } from '@/lib/listImport'
import type { ImportCheck, ImportProblem, ImportSheet } from '@/services/types/listImport'
import ClassPlan from './ClassPlan'
import ProblemList from './ProblemList'
import StepTitle from './StepTitle'
import UnreadRows from './UnreadRows'

const number = (n: number) => n.toLocaleString('en-CA')
const cell = 'px-3 py-2.5 text-right tabular-nums'
const heading = 'px-3 py-2 text-right font-medium'

interface Props {
  sheets: ImportSheet[]
  check: ImportCheck
  /** What this check says that the one before it didn't, when it was asked again. */
  changes: string[] | null
  /** Something changed after this check, so the server won't bring the lists in on it. */
  outdated: boolean
  busy: 'check' | 'apply' | null
  error: string | null
  onBack: () => void
  onCheck: () => void
  onApply: () => void
}

export default function CheckStep({ sheets, check, changes, outdated, busy, error, onBack, onCheck, onApply }: Props) {
  const { counts, problems, admins, classPlan, classPlanTotal, enrolSummary } = check
  const kinds = IMPORT_KINDS.filter((k) => sheets.some((s) => s.kind === k))
  const blocker = outdated ? null : importBlocker(check, sheets)
  const { blocking, unread, leftOut, unsure, whoIsWho, people, withoutValue } = splitProblems(problems)
  const totals = problemTotals(check)
  const somethingNew = !blocking.length && kinds.some((k) => counts[k].create > 0)

  const wayBack = (
    <button type="button" disabled={busy !== null} onClick={onBack} className="cursor-pointer rounded font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60">
      Back to what we found
    </button>
  )
  const advice = (list: ImportProblem[], rowsComeIn = false) => problemAdvice(list, sheets, rowsComeIn).map(({ text, goBack, sheetId = '' }) => (
    <p key={`${sheetId} ${text}`}>{text}{goBack && <> {wayBack}</>}</p>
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
      <div className="mt-2 max-w-[68ch] space-y-1 text-sm text-slate-600">
        <p>Students who are already here keep their details as they are.</p>
        {enrolSummary && <p>{enrolSummary}</p>}
        <UnreadRows notes={unread} sheets={sheets} />
        {unread.length > 0 && <p>If those rows matter, choose where their columns go. {wayBack}</p>}
      </div>

      {admins.length > 0 && (
        <section aria-labelledby="import-admins" className="mt-6 max-w-2xl rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <h3 id="import-admins" className="font-semibold">{admins.length === 1 ? 'This person will be an administrator' : 'These people will be administrators'}</h3>
          <p>Administrators can see and change everything at your school. If that isn’t right, change how their role is read. {wayBack}</p>
          <ul className="mt-2 max-h-60 space-y-0.5 overflow-y-auto">
            {admins.map(({ sheetId, row, name, email }) => (
              <li key={`${sheetId}-${row}`} className="break-words"><span className="font-medium">{name}</span>, {email}</li>
            ))}
          </ul>
        </section>
      )}

      {classPlan.length > 0 && <ClassPlan classes={classPlan} total={classPlanTotal} />}

      {/* Before the button, so nobody brings the rest in without seeing these. */}
      {blocking.length > 0 && (
        <ProblemList title="What needs fixing first" count={blocking.length} problems={blocking} sheets={sheets}>
          <p>Nothing can come in until this is fixed.</p>
          {advice(blocking)}
        </ProblemList>
      )}
      {leftOut.length > 0 && (
        <ProblemList title="Left out" count={totals.leftOut} problems={leftOut} sheets={sheets} few={10}>
          <p>These rows don’t come in.{somethingNew && ' The rest still do.'}</p>
          {advice(leftOut)}
        </ProblemList>
      )}

      {/* Beside the button that was just pressed: the top of the page can be far up. */}
      {changes && !outdated && (
        <div role="status" className="mt-6 max-w-2xl rounded-lg bg-side px-4 py-3 text-sm text-slate-700">
          <p className="font-medium text-slate-900">What changed since you last checked</p>
          <ul className="mt-1 space-y-0.5">{changes.map((change, i) => <li key={i}>{change}</li>)}</ul>
        </div>
      )}
      {outdated && (
        <p role="alert" className="mt-6 flex max-w-2xl gap-2 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
          Something changed since you checked, at your school or in these lists, so nothing was brought in. Check again to see what is different.
        </p>
      )}
      {error && <p role="alert" className="mt-6 max-w-2xl rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" disabled={busy !== null} onClick={onBack} className={headerButton}>Back to what we found</button>
        {outdated ? (
          <button type="button" disabled={busy !== null} onClick={onCheck} className={headerPrimary}>{busy === 'check' ? 'Checking…' : 'Check again'}</button>
        ) : (
          <button type="button" disabled={busy !== null || blocker !== null} onClick={onApply} aria-describedby={blocker ? 'import-blocker' : undefined} className={headerPrimary}>
            {busy === 'apply' ? 'Bringing them in…' : 'Bring them in'}
          </button>
        )}
        {busy === 'apply'
          ? <p role="status" className="text-sm text-slate-600">This can take a minute. Keep this page open.</p>
          : blocker && <p id="import-blocker" className="min-w-0 text-sm text-slate-600">{blocker}</p>}
      </div>

      {unsure.length > 0 && (
        <ProblemList title="Already here, but we weren’t sure" count={totals.unsure} problems={unsure} sheets={sheets}>
          <p>
            These rows count as already here, so they don’t come in. If one of them is a different child, add them by hand in{' '}
            <Link href="/students" className="font-medium text-accent hover:text-accent-strong">Students</Link>.
          </p>
        </ProblemList>
      )}
      {whoIsWho.length > 0 && (
        <ProblemList title="Make sure of these students" count={totals.whoIsWho} problems={whoIsWho} sheets={sheets}>
          <p>Each line says what happens. If your file is wrong, fix it there and drop it in again. If your school’s record is wrong, correct it in Students and check again.</p>
          {advice(whoIsWho, true)}
        </ProblemList>
      )}
      {people.length > 0 && (
        <ProblemList title="Make sure of these people" count={totals.people} problems={people} sheets={sheets}>
          <p>These rows come in, each with a new account.</p>
        </ProblemList>
      )}
      {withoutValue.length > 0 && (
        <ProblemList title="Comes in without this value" count={totals.withoutValue} problems={withoutValue} sheets={sheets}>
          <p>These rows come in. Only what is listed here is left blank.</p>
          {advice(withoutValue, true)}
        </ProblemList>
      )}
      {totals.all > problems.length && (
        <p className="mt-4 text-sm text-slate-600">Showing the first {problems.length} of {number(totals.all)}. Fix some of them and check again to see the rest.</p>
      )}
    </>
  )
}
