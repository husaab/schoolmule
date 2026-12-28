// src/components/classes/page/ClassTabs.tsx
// The class page's tab bar. Staff get the quiet kind (`line`): words with a
// line under the open one. On a student's or parent's class banner the tabs are
// in the class color's ink and the open one is a tab of the page below it. Each tab is a real link (cmd-click opens it in a new browser
// tab); a plain click goes through onSelect so the page can keep its URL
// filters in step.
'use client'

import Link from 'next/link'
import { useEffect, useRef, type MouseEvent } from 'react'
import type { ClassTab } from '@/lib/classroomRoutes'
import { CLASS_TABS, type ClassTabItem } from './tabs'

interface ClassTabsProps {
  active: ClassTab
  hrefFor: (tab: ClassTab) => string
  onSelect: (tab: ClassTab) => void
  /** The staff tabs unless a variant passes its own (the student and parent class pages). */
  tabs?: ClassTabItem[]
  /** The open tab's look: it joins the page below it (white). */
  activeClassName?: string
  variant?: 'banner' | 'line'
}

const isPlainClick = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

export default function ClassTabs({
  active,
  hrefFor,
  onSelect,
  tabs = CLASS_TABS,
  activeClassName = 'bg-white text-slate-900',
  variant = 'banner',
}: ClassTabsProps) {
  const navRef = useRef<HTMLElement>(null)

  // On a phone the bar scrolls sideways: keep the open tab in view (sideways only, never the page).
  useEffect(() => {
    const nav = navRef.current
    const tab = nav?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!nav || !tab) return
    const bar = nav.getBoundingClientRect()
    const box = tab.getBoundingClientRect()
    if (box.left < bar.left) nav.scrollLeft += box.left - bar.left - 8
    else if (box.right > bar.right) nav.scrollLeft += box.right - bar.right + 8
  }, [active])

  return (
    <nav ref={navRef} aria-label="Class" className={variant === 'line' ? '-mx-2 flex h-full gap-1 overflow-x-auto text-sm font-medium' : '-mx-1 flex gap-1 overflow-x-auto px-1 text-[15px] font-medium'}>
      {tabs.map((tab) => {
        const on = tab.id === active
        return (
          <Link
            key={tab.id}
            href={hrefFor(tab.id)}
            scroll={false}
            aria-current={on ? 'page' : undefined}
            data-tour={tab.id === 'settings' ? 'class.settingsTab' : undefined}
            onClick={(e) => {
              if (!isPlainClick(e)) return
              e.preventDefault()
              if (!on) onSelect(tab.id)
            }}
            className={
              variant === 'line'
                ? `relative flex items-center whitespace-nowrap px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                    on ? 'text-slate-900 after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent' : 'text-slate-600 hover:text-slate-900'
                  }`
                : `whitespace-nowrap rounded-t-xl px-4 pb-3 pt-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-current ${
                    on ? activeClassName : 'hover:bg-white/45'
                  }`
            }
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
