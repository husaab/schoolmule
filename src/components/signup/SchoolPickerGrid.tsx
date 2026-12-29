'use client'

import { FC } from 'react'
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import SchoolCard from './SchoolCard'
import RequestSchoolCard from './RequestSchoolCard'
import type { SignupSchool } from '@/lib/schoolUtils'

interface SchoolPickerGridProps {
  /** Already-filtered list of schools to display. */
  schools: SignupSchool[]
  /** Whether the user has typed a search query (drives the empty state). */
  hasQuery: boolean
  /** The server is still being asked, so "no match" can't be said yet. */
  searching: boolean
  /** It couldn't be asked: a school may be missing from what is shown. */
  failed: boolean
  onRetry: () => void
  onSelect: (school: SignupSchool) => void
}

const gridClass = 'grid grid-cols-2 sm:grid-cols-3 gap-4'

/**
 * Responsive grid of selectable schools, always capped with a "Start it here"
 * tile. When a search yields nothing, shows an empty state but still offers
 * the way to start a school. A search that failed says so, and never "no match".
 */
const SchoolPickerGrid: FC<SchoolPickerGridProps> = ({ schools, hasQuery, searching, failed, onRetry, onSelect }) => {
  if (hasQuery && schools.length === 0 && !failed) {
    if (searching) return <p role="status" className="py-10 text-center text-sm text-slate-500">Searching…</p>
    return (
      <div role="status" className="text-center py-10">
        <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-3">
          <MagnifyingGlassIcon className="w-6 h-6 text-slate-400" />
        </div>
        <p className="text-slate-700 font-medium">No schools match your search</p>
        <p className="text-slate-500 text-sm mt-1 mb-5">
          Check the spelling, or start your school below.
        </p>
        <div className="max-w-[200px] mx-auto">
          <RequestSchoolCard />
        </div>
      </div>
    )
  }

  return (
    <>
      {failed && (
        <p role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          We couldn&apos;t check right now.{' '}
          <button type="button" onClick={onRetry} className="cursor-pointer font-semibold underline underline-offset-2">Try again</button>
        </p>
      )}
      <div className={gridClass}>
        {schools.map(school => (
          <SchoolCard key={school.schoolCode} school={school} onSelect={onSelect} />
        ))}
        <RequestSchoolCard />
      </div>
    </>
  )
}

export default SchoolPickerGrid
