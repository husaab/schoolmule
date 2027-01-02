'use client'
// The sidebar's rows: a page, a section that opens to more pages, and a page
// inside a section. From lg a row is --nav-row (globals.css: taller when the
// window is), a finger's 44 px in the phone's drawer.

import Link from 'next/link'
import { useId, type ComponentType, type ReactNode, type SVGProps } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { navTourTarget } from '@/components/tours/navTargets'
import { AreaTile, areaOf, type Area } from '@/components/shell/areas'
import { useRememberedHref } from '@/hooks/useFilterParams'

export type RowIcon = ComponentType<SVGProps<SVGSVGElement>>

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--side-ring)'

export const rowClass = (active = false) =>
  `flex h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-[15px] transition-colors lg:h-(--nav-row) ${FOCUS} ${
    active ? 'side-row-on font-medium' : 'text-(--side-text) hover:bg-(--side-hover) hover:text-(--side-strong)'
  }`

/** A row's icon: its part of the app's colour, or a plain icon where a row has no part of its own. */
export function RowIconTile({ path, icon: Icon }: { path: string; icon: RowIcon }) {
  const area = areaOf(path)
  return area ? <AreaTile area={area} /> : <Icon className="h-5 w-5 shrink-0 text-(--side-muted)" aria-hidden="true" />
}
const toneOf = (area: Area | null) => area?.tone

/** What waits behind a row: a count, or a word ("New", "Open"). */
export function RowBadge({ children, title, amber = false }: { children: ReactNode; title?: string; amber?: boolean }) {
  return (
    <span title={title} className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${amber ? 'bg-amber-700 text-white' : 'bg-(--side-badge) text-(--side-badge-text)'}`}>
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
    <Link href={useRememberedHref(href)} data-tour={navTourTarget(href)} data-tone={toneOf(areaOf(href))} aria-current={isActive ? 'page' : undefined} className={rowClass(isActive)}>
      <RowIconTile path={href} icon={Icon} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {pill && <RowBadge amber>{pill}</RowBadge>}
      {badge !== undefined && badge > 0 && <RowBadge title={badgeTitle} amber={amber}>{badgeCount(badge)}</RowBadge>}
      {dot && <span className="h-2 w-2 shrink-0 rounded-full bg-(--side-badge)"><span className="sr-only">New</span></span>}
    </Link>
  )
}

interface NavSectionProps {
  label: string
  /** The pages' shared path: its colour. */
  path: string
  icon: RowIcon
  isOpen: boolean
  onToggle: () => void
  isActive: boolean
  badge?: number | null
  badgeTitle?: string
  children: ReactNode
}

export function NavSection({ label, path, icon, isOpen, onToggle, isActive, badge, badgeTitle, children }: NavSectionProps) {
  return (
    <div>
      {/* Closed, it carries the highlight for the page inside it; open, the page's own row does. */}
      <button type="button" onClick={onToggle} aria-expanded={isOpen} data-tone={toneOf(areaOf(path))} className={rowClass(isActive && !isOpen)}>
        <RowIconTile path={path} icon={icon} />
        <span className={`min-w-0 flex-1 truncate ${isActive ? 'font-medium' : ''}`}>{label}</span>
        {badge != null && badge > 0 && <RowBadge title={badgeTitle}>{badgeCount(badge)}</RowBadge>}
        <ChevronDownIcon className={`h-4 w-4 shrink-0 opacity-60 transition-transform duration-200 ${isOpen ? '' : '-rotate-90'}`} aria-hidden="true" />
      </button>
      {isOpen && <div className="mt-0.5 space-y-0.5 pb-1">{children}</div>}
    </div>
  )
}

/** A group of pages in a long section, under its own heading. */
export function SubNavGroup({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className="space-y-0.5">
      <p id={id} className="mb-1 ml-11 mr-3 select-none border-b border-(--side-rule) pb-1.5 pt-4 text-[13px] font-semibold leading-5 text-(--side-strong)">{label}</p>
      {children}
    </div>
  )
}

export function SubNavItem({ href, label, isActive, dot }: { href: string; label: string; isActive: boolean; dot?: string }) {
  return (
    <Link
      href={useRememberedHref(href)}
      data-tone={toneOf(areaOf(href))}
      aria-current={isActive ? 'page' : undefined}
      className={`flex h-11 items-center gap-2 rounded-lg pl-11 pr-3 text-sm transition-colors lg:h-[calc(var(--nav-row)-4px)] ${FOCUS} ${
        isActive ? 'side-row-on font-medium' : 'text-(--side-text) hover:bg-(--side-hover) hover:text-(--side-strong)'
      }`}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {dot && <span className="h-2 w-2 shrink-0 rounded-full bg-rose-600"><span className="sr-only">{dot}</span></span>}
    </Link>
  )
}

export const NavRule = () => <div className="mx-3 my-(--nav-gap) border-t border-(--side-line)" />
