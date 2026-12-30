'use client'

// Who will be made, by name, before anything is. A school that already has
// records sees here if someone it has would come in a second time.

import { useId, useState } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { gradeLabel } from '@/lib/studentAccounts'
import type { NewPerson } from '@/services/types/listImport'
import Email from './Email'
import { useFirst } from './useFirst'

const WORDS = {
  students: { title: 'New students', about: 'Each of them is added as a new student. Look for anyone your school already has.' },
  staff: { title: 'New staff', about: 'Each of them gets a new account. Look for anyone your school already has.' },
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
          {shown.map(({ sheetId, row, name, grade, email }) => (
            <li key={`${sheetId}-${row}`} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-2">
              <bdi className="min-w-0 break-words font-medium text-slate-900">{name}</bdi>
              <span className="min-w-0 break-words">{grade ? gradeLabel(grade) : email && <Email>{email}</Email>}</span>
            </li>
          ))}
        </ul>
        {more}
      </div>
    </section>
  )
}
