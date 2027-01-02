'use client'

// Who would be able to open the whole school, said before they come in.

import type { ReactNode } from 'react'
import type { ImportCheck } from '@/services/types/listImport'
import { useFirst } from './useFirst'

const SHOWN = 20

export default function NewAdmins({ check: { admins, adminsTotal }, wayBack, className = '' }: { check: ImportCheck; /** Back to where a role is read. */ wayBack: ReactNode; className?: string }) {
  const { shown, more } = useFirst(admins, adminsTotal, SHOWN)
  if (!admins.length) return null
  return (
    <section aria-labelledby="import-admins" className={`max-w-2xl rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ${className}`}>
      <h3 id="import-admins" className="font-semibold">{adminsTotal === 1 ? 'This person will be an administrator' : 'These people will be administrators'}</h3>
      <p>Administrators can see and change everything at your school. If that isn’t right, change how their role is read. {wayBack}</p>
      <ul className="mt-2 space-y-0.5">
        {shown.map(({ sheetId, row, name, email }) => (
          <li key={`${sheetId}-${row}`} className="break-words"><bdi className="font-medium">{name}</bdi>, {email}</li>
        ))}
      </ul>
      {more}
    </section>
  )
}
