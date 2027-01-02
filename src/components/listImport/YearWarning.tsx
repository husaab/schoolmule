'use client'

import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import { yearNote } from '@/lib/listImport'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'

interface Props {
  year: { id: string; label: string } | null
  /** How to choose another one from here. */
  otherwise: string
}

/** Said where the lists go into a school year that isn't the current one. */
export default function YearWarning({ year, otherwise }: Props) {
  const years = useSchoolYearStore((s) => s.years)
  const note = yearNote(year, years)
  if (!note) return null
  return (
    <p className="mb-5 flex max-w-3xl items-start gap-2 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
      <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span><strong className="font-semibold">{note}</strong> {otherwise}</span>
    </p>
  )
}
