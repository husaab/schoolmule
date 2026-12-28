// "School is closed" in one line, and until when: the staff home and the
// parent home.

import type { ReactNode } from 'react'
import { CalendarDaysIcon } from '@heroicons/react/24/outline'

export default function ClosedNotice({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p className={`flex items-center gap-2.5 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900 ${className}`}>
      <CalendarDaysIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}
