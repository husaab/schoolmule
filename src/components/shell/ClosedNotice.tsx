// "School is closed" in one line, and until when: the staff home and the
// parent home.

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRightIcon, CalendarDaysIcon } from '@heroicons/react/24/outline'

/** `link` is where to go from here: a teacher's own schedule still opens on a closed day. */
export default function ClosedNotice({ children, link, className = '' }: { children: ReactNode; link?: { href: string; text: string }; className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-2.5 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 ${className}`}>
      <CalendarDaysIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">{children}</span>
      {link && (
        <Link href={link.href} className="inline-flex shrink-0 items-center gap-1 font-medium hover:underline">
          {link.text}
          <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />
        </Link>
      )}
    </p>
  )
}
