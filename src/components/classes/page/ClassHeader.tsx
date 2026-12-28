// src/components/classes/page/ClassHeader.tsx
// The top of every class page: the shared title row (a way back to Classes as
// the person left it, the class's icon in its own colour, the subject, and
// "Grade 5 · Term 1 · lead, with co"), then the tabs. The tabs stay on screen
// while the page scrolls: under the title row from lg, under the phone's bar
// below it (classStickyHeader). The class's banner picture opens the Stream
// (ClassStreamBanner) and the class cards; the other tabs give its room to the
// work. A tab puts its own buttons in the title row with ClassHeaderActions.
'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import BackLink from '@/components/shared/BackLink'
import ClassBanner from '@/components/classes/identity/ClassBanner'
import ClassIcon from '@/components/classes/identity/ClassIcon'
import PageHeader, { PAGE_GUTTER, headerBack } from '@/components/shell/PageHeader'
import { CLASS_TABS_PX } from '@/lib/classStickyHeader'
import { classTitle, headerMeta } from '@/lib/classesHome'
import type { ClassPageData } from '@/services/types/classroom'

interface ClassHeaderProps {
  data: ClassPageData
  /** The tab bar. */
  children: ReactNode
  /** Takes the place in the title row that ClassHeaderActions fills. */
  slotRef: (el: HTMLElement | null) => void
}

export default function ClassHeader({ data, children, slotRef }: ClassHeaderProps) {
  const cls = data.class
  return (
    <>
      <PageHeader
        icon={<ClassIcon identity={cls.identity} size={36} />}
        title={cls.subject}
        meta={headerMeta(cls, data.teachers)}
        back={<BackLink to="/classes" className={headerBack}><ArrowLeftIcon className="h-3.5 w-3.5" /> Classes</BackLink>}
        primary={<div ref={slotRef} className="flex flex-wrap items-center gap-2 empty:hidden" />}
      />
      <div className={`sticky top-page-bar z-30 border-b border-line bg-white ${PAGE_GUTTER}`} style={{ height: CLASS_TABS_PX }}>
        {children}
      </div>
    </>
  )
}

/** The class's own picture and colour, at the top of the Stream. */
export function ClassStreamBanner({ data }: { data: ClassPageData }) {
  const cls = data.class
  return <ClassBanner identity={cls.identity} subject={classTitle(cls.grade, cls.subject)} wide className="mb-5 h-24 rounded-2xl" />
}

/** The place in the title row for the open tab's buttons (set by the class page). */
export const ClassHeaderSlot = createContext<HTMLElement | null>(null)

/** Buttons of the open tab, shown in the class's title row beside Ask Muley. */
export function ClassHeaderActions({ children }: { children: ReactNode }) {
  const slot = useContext(ClassHeaderSlot)
  return slot ? createPortal(children, slot) : null
}
