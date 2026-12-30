'use client'

// The classes that will be made and who gets each. A name on a timetable can
// be found to be the wrong person, and this is where someone sees it.

import { useState } from 'react'
import { gradeLabel } from '@/lib/studentAccounts'
import type { ImportClass } from '@/services/types/listImport'

const FEW = 10
const head = 'py-2 pr-4 text-left font-medium'
const cell = 'break-words py-2.5 pr-4 align-top'

/** An email that may go on to a new line before the @, rather than in the middle of a word. */
function Email({ children }: { children: string }) {
  const at = children.lastIndexOf('@')
  return at < 0 ? children : <>{children.slice(0, at)}<wbr />{children.slice(at)}</>
}

export default function ClassPlan({ classes, total }: { /** The first 200. */ classes: ImportClass[]; total: number }) {
  const [all, setAll] = useState(false)
  const shown = all ? classes : classes.slice(0, FEW)
  const number = (n: number) => n.toLocaleString('en-CA')

  return (
    <section aria-labelledby="class-plan" className="mt-8 max-w-3xl">
      <h3 id="class-plan" className="font-display text-lg font-semibold text-slate-900">Classes and their teachers ({number(total)})</h3>
      <p className="text-sm text-slate-600">Make sure each class goes to the right person.</p>
      <table className="mt-3 w-full table-fixed text-sm">
        <thead className="border-b border-line text-xs text-slate-500">
          <tr>
            <th scope="col" className={`w-[38%] sm:w-[36%] ${head}`}>Class</th>
            <th scope="col" className={`w-[18%] max-sm:hidden ${head}`}>Grade</th>
            <th scope="col" className={head}>Teacher</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-b border-line">
          {shown.map(({ sheetId, row, name, grade, teacher }) => (
            <tr key={`${sheetId}-${row}`}>
              <th scope="row" className={`${cell} text-left font-medium text-slate-900`}>
                <bdi>{name}</bdi>
                {/* A phone gives the room to the teacher's email. */}
                <span className="block font-normal text-slate-600 sm:hidden">{gradeLabel(grade)}</span>
              </th>
              <td className={`${cell} text-slate-600 max-sm:hidden`}>{gradeLabel(grade)}</td>
              <td className={cell}>
                <span className="mr-2 font-medium text-slate-900">{teacher.name ? <bdi>{teacher.name}</bdi> : <Email>{teacher.email}</Email>}</span>
                {teacher.name && <span className="inline-block max-w-full break-words text-slate-500"><Email>{teacher.email}</Email></span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length < classes.length && (
        <button type="button" onClick={() => setAll(true)} className="mt-2 cursor-pointer rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {total > classes.length ? `Show the first ${number(classes.length)}` : `Show all ${number(total)}`}
        </button>
      )}
      {all && total > classes.length && <p className="mt-2 text-sm text-slate-600">Showing the first {number(classes.length)} of {number(total)}.</p>}
    </section>
  )
}
