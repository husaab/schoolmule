'use client'

// Who will be made, by name, before anything is. A school that already has
// records sees here if someone it has would come in a second time.

import { Fragment, useId, useState } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { gradeLabel } from '@/lib/studentAccounts'
import type { NewPerson } from '@/services/types/listImport'
import Email from './Email'
import { useFirst } from './useFirst'

const WORDS = {
  students: { title: 'New students', about: 'Each of them is added as a new student. Look for anyone your school already has.' },
  staff: { title: 'New staff', about: 'Each of them gets a new account. Look for anyone your school already has.' },
  parents: { title: 'Parents and their children', about: 'A parent sees their child’s marks, reports and messages. Make sure each one has the right child.' },
}
const FEW = 10

export default function NewPeople({ kind, people, total }: { kind: keyof typeof WORDS; /** The first 200. */ people: NewPerson[]; total: number }) {
  const [open, setOpen] = useState(true)
  const { shown, more } = useFirst(people, total, FEW)
  const id = useId()
  const { title, about } = WORDS[kind]

  return (
    <section aria-label={title} className="mt-8 max-w-3xl">
      <h3 className="font-display text-lg font-semibold text-slate-900">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="flex cursor-pointer items-center gap-1.5 rounded text-left hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {title} ({total.toLocaleString('en-CA')})
          <ChevronDownIcon className={`h-4 w-4 text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </h3>
      <div id={id} hidden={!open} className="text-slate-600">
        <p className="text-sm">{about}</p>
        <ul className="mt-3 grid grid-cols-1 gap-x-10 border-t border-line text-sm md:grid-cols-2">
          {shown.map(({ sheetId, row, name, grade, email, children, hasAccount }) => (
            <li key={`${sheetId}-${row}-${email ?? ''}`} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-2">
              <span className="min-w-0 break-words">
                <bdi className="font-medium text-slate-900">{name || email}</bdi>
                {children && <span className="block">{children.map((child, i) => <Fragment key={`${i} ${child}`}>{i > 0 && ', '}<bdi>{child}</bdi></Fragment>)}</span>}
              </span>
              <span className="min-w-0 break-words">
                {grade ? gradeLabel(grade) : email && <Email>{email}</Email>}
                {hasAccount && <span className="block text-xs text-slate-500">Has an account</span>}
              </span>
            </li>
          ))}
        </ul>
        {more}
      </div>
    </section>
  )
}
