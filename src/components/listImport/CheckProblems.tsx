'use client'

// What a check has to say about single rows, for the page (CheckStep) and the
// dialog over another page (ImportDialog): what is held back, which comes before the button, and
// what is worth a look though it holds nothing up.

import type { ReactNode } from 'react'
import Link from 'next/link'
import { IMPORT_KINDS, problemAdvice, problemTotals, splitProblems, type LookList } from '@/lib/listImport'
import type { ImportCheck, ImportProblem, ImportSheet } from '@/services/types/listImport'
import ProblemList from './ProblemList'
import Said from './Said'

/** Where a line that names one of the lists goes. */
export const listId = (list: LookList) => `import-${list}`

interface Props {
  check: ImportCheck
  sheets: ImportSheet[]
  /** Shown beside what is put right on the step before. */
  wayBack: ReactNode
}

function Advice({ problems, sheets, wayBack, rowsComeIn = false }: { problems: ImportProblem[]; sheets: ImportSheet[]; wayBack: ReactNode; rowsComeIn?: boolean }) {
  return problemAdvice(problems, sheets, rowsComeIn).map(({ text, goBack, sheetId = '' }) => (
    <p key={`${sheetId} ${text}`}><Said>{text}</Said>{goBack && <> {wayBack}</>}</p>
  ))
}

/** What stops everything, and the rows that are left out. */
export function HeldBack({ check, sheets, wayBack }: Props) {
  const { blocking, leftOut } = splitProblems(check.problems)
  const totals = problemTotals(check)
  const somethingNew = !blocking.length && IMPORT_KINDS.some((k) => check.counts[k].create + (check.counts[k].linked ?? 0) > 0)
  return (
    <>
      {blocking.length > 0 && (
        <ProblemList title="What needs fixing first" count={blocking.length} problems={blocking} sheets={sheets}>
          <p>Nothing can come in until this is fixed.</p>
          <Advice problems={blocking} sheets={sheets} wayBack={wayBack} />
        </ProblemList>
      )}
      {totals.leftOut > 0 && (
        <ProblemList title="Left out" count={totals.leftOut} problems={leftOut} sheets={sheets} few={10}>
          <p>These rows don’t come in.{somethingNew && ' The rest still do.'}</p>
          <Advice problems={leftOut} sheets={sheets} wayBack={wayBack} />
        </ProblemList>
      )}
    </>
  )
}

/** The rows that may be somebody who is here, and the ones that come in without a value. */
export function WorthALook({ check, sheets, wayBack, inStudents = false }: Props & { /** It is shown over the Students page. */ inStudents?: boolean }) {
  const { unsure, whoIsWho, people, partly, withoutValue, others } = splitProblems(check.problems)
  const totals = problemTotals(check)
  return (
    <>
      {totals.unsure > 0 && (
        <ProblemList id={listId('unsure')} title="Already here, but we weren’t sure" count={totals.unsure} problems={unsure} sheets={sheets}>
          <p>
            These rows count as already here, so they don’t come in. If one of them is a different child, add them by hand in{' '}
            {inStudents ? 'Students' : <Link href="/students" className="font-medium text-accent hover:text-accent-strong">Students</Link>}.
          </p>
        </ProblemList>
      )}
      {totals.whoIsWho > 0 && (
        <ProblemList id={listId('whoIsWho')} title="Make sure of these students" count={totals.whoIsWho} problems={whoIsWho} sheets={sheets}>
          <p>Each line says what happens. If your file is wrong, fix it there and drop it in again. If your school’s record is wrong, correct it in Students and check again.</p>
          <Advice problems={whoIsWho} sheets={sheets} wayBack={wayBack} rowsComeIn />
        </ProblemList>
      )}
      {totals.people > 0 && (
        <ProblemList id={listId('people')} title="Make sure of these people" count={totals.people} problems={people} sheets={sheets}>
          <p>These rows come in, each with a new account.</p>
        </ProblemList>
      )}
      {totals.partly > 0 && (
        <ProblemList id={listId('partly')} title="Make sure of these parents" count={totals.partly} problems={partly} sheets={sheets}>
          <p>These rows come in, except for what each line says.</p>
          <Advice problems={partly} sheets={sheets} wayBack={wayBack} rowsComeIn />
        </ProblemList>
      )}
      {totals.withoutValue > 0 && (
        <ProblemList id={listId('withoutValue')} title="Comes in without this value" count={totals.withoutValue} atLeast={totals.atLeast} problems={withoutValue} sheets={sheets}>
          <p>These rows come in. Only what is listed here is left blank.</p>
          <Advice problems={withoutValue} sheets={sheets} wayBack={wayBack} rowsComeIn />
        </ProblemList>
      )}
      {totals.others > 0 && (
        <ProblemList id={listId('others')} title="Other notes" count={totals.others} problems={others} sheets={sheets} />
      )}
      {totals.all > check.problems.length && (
        <p className="mt-4 text-sm text-slate-600">Showing the first {check.problems.length} of {totals.all.toLocaleString('en-CA')}. Fix some of them and check again to see the rest.</p>
      )}
    </>
  )
}
