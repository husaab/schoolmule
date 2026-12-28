'use client'
// The sidebar's rows: a page, a section that opens to more pages, and a page
// inside a section. From lg a row is --nav-row (globals.css: taller when the
// window is), a finger's 44 px in the phone's drawer.

import Link from 'next/link'
import type { ComponentType, ReactNode, SVGProps } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { navTourTarget } from '@/components/tours/navTargets'
import { useRememberedHref } from '@/hooks/useFilterParams'

export type RowIcon = ComponentType<SVGProps<SVGSVGElement>>

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent'

export const rowClass = (active = false) =>
  `flex h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-[15px] transition-colors lg:h-(--nav-row) ${FOCUS} ${
    active ? 'bg-accent-soft font-medium text-slate-900' : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
  }`

export const rowIconClass = (active = false) => `h-5 w-5 shrink-0 ${active ? 'text-accent' : 'text-slate-500'}`

/** What waits behind a row: a count, or a word ("New", "Open"). */
export function RowBadge({ children, title, amber = false }: { children: ReactNode; title?: string; amber?: boolean }) {
  return (
    <span title={title} className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums text-white ${amber ? 'bg-amber-700' : 'bg-accent'}`}>
      {children}
      {title && <span className="sr-only"> {title}</span>}
    </span>
  )
}

export const badgeCount = (n: number) => (n > 99 ? '99+' : n)

interface NavItemProps {
  href: string
  label: string
  icon: RowIcon
  isActive: boolean
  badge?: number
  badgeTitle?: string
  pill?: string
  /** Something new here, without a count. */
  dot?: boolean
  /** The parent portal's amber for what is waiting. */
  amber?: boolean
}

/** Nav hrefs re-expand each page's remembered filters (filter memory), so returning to Students shows the grade that was picked. */
export function NavItem({ href, label, icon: Icon, isActive, badge, badgeTitle, pill, dot, amber }: NavItemProps) {
  return (
    <Link href={useRememberedHref(href)} data-tour={navTourTarget(href)} aria-current={isActive ? 'page' : undefined} className={rowClass(isActive)}>
      <Icon className={rowIconClass(isActive)} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {pill && <RowBadge amber>{pill}</RowBadge>}
      {badge !== undefined && badge > 0 && <RowBadge title={badgeTitle} amber={amber}>{badgeCount(badge)}</RowBadge>}
      {dot && <span className="h-2 w-2 shrink-0 rounded-full bg-accent"><span className="sr-only">New</span></span>}
    </Link>
  )
}

interface NavSectionProps {
  label: string
  icon: RowIcon
  isOpen: boolean
  onToggle: () => void
  isActive: boolean
  badge?: number | null
  badgeTitle?: string
  children: ReactNode
}

export function NavSection({ label, icon: Icon, isOpen, onToggle, isActive, badge, badgeTitle, children }: NavSectionProps) {
  return (
    <div>
      {/* Closed, it carries the highlight for the page inside it; open, the page's own row does. */}
      <button type="button" onClick={onToggle} aria-expanded={isOpen} className={rowClass(isActive && !isOpen)}>
        <Icon className={rowIconClass(isActive)} aria-hidden="true" />
        <span className={`min-w-0 flex-1 truncate ${isActive ? 'font-medium text-slate-900' : ''}`}>{label}</span>
        {badge != null && badge > 0 && <RowBadge title={badgeTitle}>{badgeCount(badge)}</RowBadge>}
        <ChevronDownIcon className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${isOpen ? '' : '-rotate-90'}`} aria-hidden="true" />
      </button>
      {isOpen && <div className="mt-0.5 space-y-0.5 pb-1">{children}</div>}
    </div>
  )
}

/** Splits a long section into groups. */
export function SubNavGroup({ label }: { label: string }) {
  return <p className="select-none pb-1 pl-11 pt-3 text-xs text-slate-500">{label}</p>
}

export function SubNavItem({ href, label, isActive, dot }: { href: string; label: string; isActive: boolean; dot?: string }) {
  return (
    <Link
      href={useRememberedHref(href)}
      aria-current={isActive ? 'page' : undefined}
      className={`flex h-11 items-center gap-2 rounded-lg pl-11 pr-3 text-sm transition-colors lg:h-[calc(var(--nav-row)-4px)] ${FOCUS} ${
        isActive ? 'bg-accent-soft font-medium text-slate-900' : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
      }`}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {dot && <span className="h-2 w-2 shrink-0 rounded-full bg-rose-600"><span className="sr-only">{dot}</span></span>}
    </Link>
  )
}

export const NavRule = () => <div className="mx-3 my-(--nav-gap) border-t border-line" />
