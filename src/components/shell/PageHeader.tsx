'use client'
// A page's title row: what the page is, its buttons, and Ask Muley, always in
// the same place at the top right with the page's one main button beside it.
// From lg it stays at the top while the page scrolls (there is no bar above
// it), so it must be a direct child of the page's full-height container. On a
// phone it scrolls away under the bar (Navbar), which carries Muley.
// Its height can change (a back link, buttons on a second line), so it tells
// the page through --page-bar where the next sticky thing starts (`top-page-bar`).
//
//   <main className={PAGE}>
//     <PageHeader title="Students" meta="110 active" primary={<Button>…</Button>} />
//     <div className={PAGE_BODY}>…</div>
//   </main>

import { useEffect, useRef, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import AskMuley from '@/components/muley/AskMuley'
import { AreaTile, areaOf } from './areas'

/** The page beside the sidebar and under the phone's bar. */
export const PAGE = 'min-h-screen bg-white pt-page-top lg:ml-sidebar'
/** The same side margins as the title row. */
export const PAGE_GUTTER = 'px-4 lg:px-8'
/** What follows the title row. */
export const PAGE_BODY = `${PAGE_GUTTER} pb-10 pt-4`
/** One sentence under the title that says something the title doesn't. */
export const PAGE_LEAD = 'mb-5 max-w-[68ch] text-sm text-slate-500'

const HEADER_BUTTON = 'inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 lg:h-9'
/** The title row's one main button, for a button or a link. */
export const headerPrimary = `${HEADER_BUTTON} bg-accent text-on-accent hover:bg-accent-strong`
/** The same in the parent portal's amber. */
export const headerPrimaryParent = `${HEADER_BUTTON} bg-amber-700 text-white hover:bg-amber-800 focus-visible:ring-amber-600`
/** Any other button in the title row. */
export const headerButton = `${HEADER_BUTTON} bg-fill text-slate-900 hover:bg-slate-200`

interface PageHeaderProps {
  title: ReactNode
  /** A short fact beside the title: "110 active", "Term 1 · 2026–2027". */
  meta?: ReactNode
  /** The way back, first in the row (HeaderBack, AdminBackLink). */
  back?: ReactNode
  /** A mark before the title (a class's icon, an avatar). */
  icon?: ReactNode
  /** The page's other buttons and pickers. */
  actions?: ReactNode
  /** The page's one main button. */
  primary?: ReactNode
  /** Under the title and stuck with it (tabs). */
  children?: ReactNode
  /** The page's own side margins, when they aren't the usual ones. */
  gutter?: string
  className?: string
}

export default function PageHeader({ title, meta, back, icon, actions, primary, children, gutter = PAGE_GUTTER, className = '' }: PageHeaderProps) {
  const ref = useRef<HTMLElement>(null)
  const area = areaOf(usePathname())
  useEffect(() => {
    const el = ref.current
    const page = el?.parentElement
    if (!el || !page) return
    const wide = window.matchMedia('(min-width: 1024px)')
    const measure = () => {
      if (wide.matches) page.style.setProperty('--page-bar', `${el.offsetHeight}px`)
      else page.style.removeProperty('--page-bar')
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    wide.addEventListener('change', measure)
    return () => {
      observer.disconnect()
      wide.removeEventListener('change', measure)
      page.style.removeProperty('--page-bar')
    }
  }, [])

  return (
    <header ref={ref} className={`page-band z-30 lg:sticky lg:top-0 print:static ${className}`}>
      <div className={`flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 py-2 lg:min-h-16 ${gutter}`}>
        {/* One group, so a long title wraps beside the back button and never drops under it. */}
        <div className="flex min-w-0 grow items-center gap-x-3">
          {back}
          {icon ?? (!back && area && <AreaTile area={area} size={38} className="max-sm:hidden" />)}
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
            <h1 className="min-w-0 font-display text-2xl font-semibold leading-8 text-slate-900">{title}</h1>
            {meta && <div className="min-w-0 text-sm text-slate-500">{meta}</div>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 empty:hidden lg:ml-auto lg:justify-end print:hidden">
          {actions}
          <AskMuley />
          {primary}
        </div>
      </div>
      {children}
    </header>
  )
}
