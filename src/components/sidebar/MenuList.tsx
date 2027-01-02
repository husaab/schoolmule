'use client'
// The menu's list of pages, and how the last page left it. Every page draws a
// menu of its own, so what should carry on from one page to the next is kept
// out here: how far down it was scrolled, and which sections were open.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

/** Null until the menu has been drawn once since the browser loaded the page. */
let leftAt: number | null = null
const openSections = new Map<string, boolean>()

/** Scrolls the list just far enough to show the page it is on. Only the list moves, never the page. */
function showCurrentPage(list: HTMLElement) {
  const row = list.querySelector('[aria-current="page"]')
  if (!row) return
  const [box, at] = [list.getBoundingClientRect(), row.getBoundingClientRect()]
  if (at.top < box.top) list.scrollTop -= box.top - at.top
  else if (at.bottom > box.bottom) list.scrollTop += at.bottom - box.bottom
}

export function MenuList({ children }: { children: ReactNode }) {
  const listRef = useRef<HTMLElement>(null)

  // Before it is painted, so pressing a page doesn't move the menu under the pointer.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    if (leftAt !== null) list.scrollTop = leftAt
    showCurrentPage(list)
  }, [])

  return (
    <nav
      ref={listRef}
      aria-label="Main"
      onScroll={(e) => { leftAt = e.currentTarget.scrollTop }}
      className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-2 pt-1"
    >
      {children}
    </nav>
  )
}

/** Whether a section is open, and its toggle: open while it holds the page, and otherwise as it was left. */
export function useMenuSection(id: string, holdsPage: boolean): [boolean, () => void] {
  const [open, setOpen] = useState(() => holdsPage || openSections.get(id) === true)
  useEffect(() => { openSections.set(id, open) }, [id, open])
  return [open, () => setOpen((was) => !was)]
}
