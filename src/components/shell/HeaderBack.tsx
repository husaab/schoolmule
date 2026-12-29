'use client'
// The way back, first in a page's title row: a quiet button that names the page
// it goes to ("← Classes"). A phone shows the arrow alone; the name is still
// read out. Pass it to PageHeader's `back`, or give it `inBody` where it stands
// alone above the content: there is room for the name on a phone too.
//
//   back={<HeaderBack to="/classes">Classes</HeaderBack>}     remembers that list's filters
//   back={<HeaderBack href="/reports">Reports</HeaderBack>}   goes exactly there
//   back={<HeaderBack onClick={leave}>Planner</HeaderBack>}   asks something first

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import BackLink from '@/components/shared/BackLink'

const BUTTON = 'inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-fill text-[15px] font-medium text-slate-900 transition-colors hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 print:hidden'
const IN_ROW = `${BUTTON} w-10 sm:w-auto sm:max-w-60 sm:pl-2.5 sm:pr-3.5`
const IN_BODY = `${BUTTON} max-w-full self-start pl-2.5 pr-3.5`

type HeaderBackProps = { children: ReactNode; inBody?: boolean } & (
  | { to: string; href?: never; onClick?: never }
  | { href: string; to?: never; onClick?: never }
  | { onClick: () => void; to?: never; href?: never }
)

export default function HeaderBack({ children, inBody = false, to, href, onClick }: HeaderBackProps) {
  const className = inBody ? IN_BODY : IN_ROW
  const inside = (
    <>
      <ArrowLeftIcon className={`shrink-0 ${inBody ? 'size-[18px]' : 'size-5 sm:size-[18px]'}`} strokeWidth={2} aria-hidden="true" />
      <span className={inBody ? 'truncate' : 'sr-only sm:not-sr-only sm:truncate'}>{children}</span>
    </>
  )
  if (to) return <BackLink to={to} className={className}>{inside}</BackLink>
  if (href) return <Link href={href} className={className}>{inside}</Link>
  return <button type="button" onClick={onClick} className={className}>{inside}</button>
}
