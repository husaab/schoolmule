// A part of a page under its own heading, with rows and hairlines instead of a
// box around it: the homes' lists ("Needs you", "New grades").

import type { ReactNode } from 'react'
import Link from 'next/link'

interface PageSectionProps {
  title: string
  /** A short fact beside the heading: "3 new". */
  meta?: ReactNode
  /** The page with all of it. */
  more?: { href: string; label: string }
  children: ReactNode
  className?: string
}

/** One row of such a list, when the whole row is a link. */
export const sectionRow =
  'flex min-h-12 items-center gap-3 border-b border-line py-2 transition-colors hover:bg-side focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent'

export default function PageSection({ title, meta, more, children, className = '' }: PageSectionProps) {
  return (
    <section aria-label={title} className={className}>
      <div className="flex min-h-9 items-baseline gap-2">
        <h2 className="font-display text-lg font-semibold text-slate-900">{title}</h2>
        {meta && <span className="text-sm text-slate-500">{meta}</span>}
        {more && (
          <Link href={more.href} className="ml-auto shrink-0 rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            {more.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}
