'use client'
// A panel opened from a row of the sidebar: the school menu, today's schedule,
// help and tours, the account menu. The sidebar scrolls and would clip it, so
// it renders over the page. From lg it opens beside the sidebar (or under its
// row), and in the phone's drawer it opens over the drawer, inside the screen.
// Escape or a press elsewhere closes it; focus goes back to the row.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

export interface SidebarTrigger {
  ref: RefObject<HTMLButtonElement | null>
  type: 'button'
  onClick: () => void
  'aria-haspopup': 'dialog'
  'aria-expanded': boolean
}

interface SidebarPopoverProps {
  /** Read out for the panel. */
  label: string
  trigger: (props: SidebarTrigger) => ReactNode
  children: (close: () => void) => ReactNode
  width?: number
  /** Beside the sidebar from lg (a row's panel), or under or over its row (the header, the account). */
  side?: 'beside' | 'below' | 'above'
  /** Runs each time it opens (load what it shows). */
  onOpen?: () => void
}

const EDGE = 8

export default function SidebarPopover({ label, trigger, children, width = 320, side = 'beside', onOpen }: SidebarPopoverProps) {
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<{ left: number; top: number; width: number } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  const close = useCallback(() => {
    setOpen(false)
    setPlace(null)
  }, [])

  const measure = useCallback(() => {
    if (!button.current || !panel.current) return
    const row = button.current.getBoundingClientRect()
    const height = panel.current.offsetHeight
    const screen = { width: document.documentElement.clientWidth, height: window.innerHeight }
    const w = Math.min(width, screen.width - EDGE * 2)
    const docked = screen.width >= 1024
    const beside = docked && side === 'beside'
    const left = beside ? (button.current.closest('aside')?.getBoundingClientRect().right ?? row.right) + EDGE : Math.max(EDGE, Math.min(row.left, screen.width - w - EDGE))
    const under = row.bottom + 6
    const over = row.top - 6 - height
    const wanted = beside ? row.top - 8 : side === 'above' ? over : under + height > screen.height - EDGE && over > EDGE ? over : under
    setPlace({ left, width: w, top: Math.max(EDGE, Math.min(wanted, screen.height - height - EDGE)) })
  }, [width, side])

  // Placed once drawn, and again when what it shows arrives and changes its height.
  useLayoutEffect(() => {
    if (!open || !panel.current) return
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(panel.current)
    window.addEventListener('resize', measure)
    return () => { watch.disconnect(); window.removeEventListener('resize', measure) }
  }, [open, measure])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const at = e.target as Node
      if (!panel.current?.contains(at) && !button.current?.contains(at)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Handled: a running tour or the drawer doesn't also act on this Escape.
      e.preventDefault()
      e.stopPropagation()
      close()
      button.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey, true)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey, true) }
  }, [open, close])

  return (
    <>
      {trigger({
        ref: button,
        type: 'button',
        onClick: () => { if (open) return close(); onOpen?.(); setOpen(true) },
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
      })}
      {open && createPortal(
        <div
          ref={panel}
          role="dialog"
          aria-label={label}
          data-sidebar-popover=""
          style={{ left: place?.left ?? 0, top: place?.top ?? 0, width: place?.width ?? width, visibility: place ? 'visible' : 'hidden' }}
          className="fixed z-[57] max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-2xl border border-line bg-white shadow-xl"
        >
          {children(close)}
        </div>,
        document.body,
      )}
    </>
  )
}
