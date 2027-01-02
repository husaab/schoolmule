'use client'

import { FC } from 'react'
import Link from 'next/link'
import { PlusIcon } from '@heroicons/react/24/outline'
import { trackEvent } from '@/components/marketing/film/filmEvents'

/**
 * The directory's last tile, for someone whose school isn't on SchoolMule yet:
 * they can start it themselves on /start. Styled to sit alongside the
 * SchoolCards as a dashed "add" tile.
 */
const RequestSchoolCard: FC = () => {
  return (
    <Link
      href="/start"
      onClick={() => trackEvent('start_click', { from: 'signup-tile' })}
      className="group flex flex-col items-center justify-center text-center gap-3 p-5 bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl hover:border-cyan-400 hover:bg-white focus:outline-none focus-visible:border-cyan-500 focus-visible:ring-2 focus-visible:ring-cyan-200 transition-all duration-200"
    >
      <span className="flex items-center justify-center w-[72px] h-[72px] rounded-xl bg-white ring-1 ring-slate-200 text-accent">
        <PlusIcon className="w-7 h-7" aria-hidden="true" />
      </span>
      <span className="text-sm font-semibold text-slate-700 leading-snug">
        Don&apos;t see your school?{' '}
        <span className="block font-medium text-accent mt-0.5">
          Start it here
        </span>
      </span>
    </Link>
  )
}

export default RequestSchoolCard
