'use client'

// What an import kept of its check, once it is in, for the page (DoneStep) and
// the dialog over another page (ImportDialog).

import { doneProblems, rowsIn } from '@/lib/listImport'
import type { ImportBatch } from '@/services/types/listImport'
import ProblemList from './ProblemList'

export default function DoneProblems({ batch }: { batch: ImportBatch }) {
  // The first 200 of each are kept, for 30 days; how many there were, for good.
  if (!batch.summary?.leftOut?.problems) return null
  const { lists: { leftOut, unsure, whoIsWho, people, partly, withoutValue, others }, totals } = doneProblems(batch.summary)
  return (
    <>
      {totals.leftOut > 0 && (
        <ProblemList title="Left out" count={totals.leftOut} problems={leftOut} sheets={batch.sheets} kept={rowsIn(leftOut)}>
          <p>Put right what is listed here and bring the file in again. Whoever is already here isn’t added twice. You can also add them by hand.</p>
        </ProblemList>
      )}

      {totals.unsure > 0 && (
        <ProblemList title="Already here, but we weren’t sure" count={totals.unsure} problems={unsure} sheets={batch.sheets} kept={unsure.length}>
          <p>These rows didn’t come in. If one of them is a different child, add them by hand in Students.</p>
        </ProblemList>
      )}

      {totals.whoIsWho > 0 && (
        <ProblemList title="Make sure of these students" count={totals.whoIsWho} problems={whoIsWho} sheets={batch.sheets} kept={rowsIn(whoIsWho)}>
          <p>Each line says what was done. If something isn’t right, correct it in Students.</p>
        </ProblemList>
      )}
      {totals.people > 0 && (
        <ProblemList title="Make sure of these people" count={totals.people} problems={people} sheets={batch.sheets} kept={people.length}>
          <p>Each of them came in with a new account. If someone has two now, archive one of them in Users.</p>
        </ProblemList>
      )}
      {totals.partly > 0 && (
        <ProblemList title="Make sure of these parents" count={totals.partly} problems={partly} sheets={batch.sheets} kept={partly.length}>
          <p>These rows came in, except for what each line says. Put it right in your file and bring it in again, or link the parent by hand in Parent Relations.</p>
        </ProblemList>
      )}
      {totals.withoutValue > 0 && (
        <ProblemList title="Came in without this value" count={totals.withoutValue} atLeast={totals.atLeast} problems={withoutValue} sheets={batch.sheets} kept={withoutValue.length}>
          <p>These rows came in. Only what is listed here was left blank, and you can add it by hand.</p>
        </ProblemList>
      )}
      {totals.others > 0 && <ProblemList title="Other notes" count={totals.others} problems={others} sheets={batch.sheets} kept={others.length} />}
    </>
  )
}
