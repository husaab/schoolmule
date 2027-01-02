'use client'
// One colour and one icon for each part of the app, the same in the sidebar and
// beside the page's title: blue is Students wherever you meet it. The colours
// themselves are the [data-tone] rules in globals.css. Violet is Muley's (AI)
// and red is for what is wrong, so neither is a part's colour.

import { useLayoutEffect, type ComponentType, type SVGProps } from 'react'
import { usePathname } from 'next/navigation'
import {
  AcademicCapIcon, BanknotesIcon, BookOpenIcon, CalendarDaysIcon, ChartBarIcon, ChatBubbleLeftRightIcon,
  ClipboardDocumentCheckIcon, ClipboardDocumentListIcon, ClockIcon, Cog6ToothIcon, DocumentChartBarIcon, HomeIcon,
  IdentificationIcon, InboxIcon, PencilSquareIcon, PhotoIcon, PresentationChartLineIcon, QuestionMarkCircleIcon, RocketLaunchIcon, ShieldCheckIcon,
  ShoppingBagIcon, SparklesIcon, TrophyIcon, UserCircleIcon, UserGroupIcon,
} from '@heroicons/react/20/solid'

export type Tone = 'teal' | 'blue' | 'orange' | 'pink' | 'sky' | 'indigo' | 'green' | 'amber' | 'navy' | 'slate'
export interface Area { tone: Tone; Icon: ComponentType<SVGProps<SVGSVGElement>> }

const at = (tone: Tone, Icon: Area['Icon']): Area => ({ tone, Icon })

/** The longest path that starts the page's own wins. */
const AREAS: Record<string, Area> = {
  '/get-started': at('amber', RocketLaunchIcon),
  '/dashboard': at('teal', HomeIcon),
  '/students': at('blue', UserGroupIcon),
  '/classes': at('orange', AcademicCapIcon),
  '/messages': at('pink', InboxIcon),
  '/media-library': at('sky', PhotoIcon),
  '/analytics': at('indigo', PresentationChartLineIcon),
  '/attendance': at('green', ClipboardDocumentCheckIcon),
  '/reports': at('sky', ChartBarIcon),
  '/student-views': at('amber', TrophyIcon),
  '/student-notes': at('indigo', PencilSquareIcon),
  '/report-cards': at('pink', DocumentChartBarIcon),
  '/my-schedule': at('teal', CalendarDaysIcon),
  '/school-schedule': at('orange', CalendarDaysIcon),
  '/staff-attendance': at('blue', IdentificationIcon),
  '/my-attendance': at('blue', UserCircleIcon),
  '/my-meetings': at('indigo', ClockIcon),
  '/admin-panel/parent-teacher-meetings': at('indigo', ClockIcon),
  '/admin-panel/forms': at('orange', ClipboardDocumentListIcon),
  '/admin-panel/shop': at('pink', ShoppingBagIcon),
  '/finance': at('green', BanknotesIcon),
  '/admin-panel': at('navy', ShieldCheckIcon),
  // Plan and billing's other address.
  '/billing': at('navy', ShieldCheckIcon),
  '/whats-new': at('amber', SparklesIcon),
  '/support': at('sky', QuestionMarkCircleIcon),
  '/settings': at('slate', Cog6ToothIcon),
  '/student': at('indigo', HomeIcon),
  '/student/todo': at('green', ClipboardDocumentCheckIcon),
  '/student/grades': at('blue', ChartBarIcon),
  '/student/messages': at('pink', InboxIcon),
  '/parent/dashboard': at('amber', HomeIcon),
  '/parent/classes': at('orange', AcademicCapIcon),
  '/parent/grades': at('blue', BookOpenIcon),
  '/parent/messages': at('pink', InboxIcon),
  '/parent/meetings': at('indigo', ClockIcon),
  '/parent/photos': at('sky', PhotoIcon),
  '/parent/attendance': at('green', ClipboardDocumentCheckIcon),
  '/parent/calendar': at('teal', CalendarDaysIcon),
  '/parent/feedback': at('sky', ChatBubbleLeftRightIcon),
  '/parent/report-cards': at('pink', DocumentChartBarIcon),
  '/parent/shop': at('orange', ShoppingBagIcon),
  '/parent/staff': at('blue', UserGroupIcon),
  '/parent/payments': at('green', BanknotesIcon),
}
const PATHS = Object.keys(AREAS).sort((a, b) => b.length - a.length)

export function areaOf(path: string): Area | null {
  const key = PATHS.find((p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`))
  return key ? AREAS[key] : null
}

/** Puts the open page's colour on the whole page, for whatever shows it (the title row, the picked filter). */
export function PageTone() {
  const tone = areaOf(usePathname())?.tone
  useLayoutEffect(() => {
    const root = document.documentElement
    if (tone) root.dataset.tone = tone
    return () => { delete root.dataset.tone }
  }, [tone])
  return null
}

/** The area's icon on its colour. */
export function AreaTile({ area, size = 26, className = '' }: { area: Area; size?: number; className?: string }) {
  const { tone, Icon } = area
  return (
    <span data-tone={tone} aria-hidden="true" className={`area-tile grid shrink-0 place-items-center text-white ${className}`} style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}>
      <Icon style={{ width: size * 0.62, height: size * 0.62 }} />
    </span>
  )
}
