'use client'
// Muley's round button. A person can drag it anywhere: let go, it snaps to the
// nearer side of the page at the height it was dropped (lib/muley/launcher).
// An × at its top right, shown while the pointer is over it, on keyboard focus,
// or after a long press on a touch screen, tucks it into a thin tab on that
// edge with Muley peeking out; the tab brings the button back. Both are
// remembered per person on this device (hooks/useMuleyLauncher).

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { XMarkIcon } from '@heroicons/react/20/solid'
import MuleyAvatar from './MuleyAvatar'
import type { MuleyTone } from './tone'
import { dropLauncher, LAUNCHER_DRAG_SLOP, placeLauncher, type LauncherArea, type LauncherSpot } from '@/lib/muley/launcher'

const SIZE = 64
const TAB_HEIGHT = 56
/** A touch held this long without moving shows the ×. */
const LONG_PRESS_MS = 450
/** How long the × stays after a long press, unless something else is touched. */
const ARMED_MS = 5000

/**
 * The screen less its scrollbar, where the page starts (beside the sidebar
 * where it is docked, from `lg` up), and the gaps the button keeps: 16 points,
 * 24 from `lg` up.
 */
const measure = (): LauncherArea => {
  const wide = window.matchMedia('(min-width: 1024px)').matches
  // Its width as laid out, not where it is mid-slide: widening past `lg` slides it in for 300ms.
  const left = wide ? (document.getElementById('mobile-sidebar')?.offsetWidth ?? 0) : 0
  const gap = wide ? 24 : 16
  return { left, width: document.documentElement.clientWidth, height: window.innerHeight, size: SIZE, edge: gap, top: gap, bottom: gap }
}

const same = (a: LauncherArea, b: LauncherArea) => a.left === b.left && a.width === b.width && a.height === b.height && a.edge === b.edge

/** The area, measured again when the window changes size and whenever `page` changes (a page may or may not have the sidebar). */
export function useLauncherArea(page: unknown): LauncherArea {
  const [area, setArea] = useState(measure)
  useEffect(() => {
    const update = () => setArea((was) => {
      const now = measure()
      return same(was, now) ? was : now
    })
    // After the new page has drawn its sidebar.
    const frame = requestAnimationFrame(update)
    window.addEventListener('resize', update)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', update)
    }
  }, [page])
  return area
}

const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), Math.max(low, high))

type Drag = { pointer: number; startX: number; startY: number; x0: number; y0: number; x: number; y: number; moved: boolean }

type Props = {
  spot: LauncherSpot
  area: LauncherArea
  /** Tucked into the edge (the spot's own choice, unless a Muley tour needs the button). */
  tucked: boolean
  tone: MuleyTone
  /** The button, or the tab while tucked: where focus goes back to when the panel closes. */
  focusRef: RefObject<HTMLButtonElement | null>
  onOpen: () => void
  onChange: (spot: LauncherSpot) => void
}

export default function MuleyLauncher({ spot, area, tucked, tone, focusRef, onOpen, onChange }: Props) {
  const home = placeLauncher(spot, area)
  // Where the button is while it is being dragged.
  const [live, setLive] = useState<{ x: number; y: number } | null>(null)
  // A long press on a touch screen shows the ×.
  const [armed, setArmed] = useState(false)
  const drag = useRef<Drag | null>(null)
  // The click that follows a drag or a long press is not a press.
  const swallow = useRef(false)
  const hold = useRef<number | undefined>(undefined)
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => () => window.clearTimeout(hold.current), [])

  useEffect(() => {
    if (!armed) return
    const timer = window.setTimeout(() => setArmed(false), ARMED_MS)
    const elsewhere = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setArmed(false)
    }
    document.addEventListener('pointerdown', elsewhere, true)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', elsewhere, true)
    }
  }, [armed])

  const tuck = (next: boolean) => {
    setArmed(false)
    onChange({ ...spot, tucked: next })
    // Focus goes to what took its place (the tab, or the button back again).
    requestAnimationFrame(() => focusRef.current?.focus())
  }

  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // A second finger while one is down is ignored.
    if (drag.current && !e.isPrimary) return
    if (drag.current?.moved) setLive(null)
    swallow.current = false
    drag.current = { pointer: e.pointerId, startX: e.clientX, startY: e.clientY, x0: home.x, y0: home.y, x: home.x, y: home.y, moved: false }
    // Every move and the lift come back here, however fast the pointer leaves the button.
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Not a live pointer: moves still arrive while it is over the button.
    }
    window.clearTimeout(hold.current)
    if (e.pointerType !== 'mouse') {
      hold.current = window.setTimeout(() => {
        if (drag.current && !drag.current.moved) {
          swallow.current = true
          setArmed(true)
        }
      }, LONG_PRESS_MS)
    }
  }

  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointer) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.moved) {
      if (Math.hypot(dx, dy) < LAUNCHER_DRAG_SLOP) return
      d.moved = true
      window.clearTimeout(hold.current)
      setArmed(false)
    }
    d.x = clamp(d.x0 + dx, 0, area.width - SIZE)
    d.y = clamp(d.y0 + dy, 0, area.height - SIZE)
    setLive({ x: d.x, y: d.y })
  }

  const end = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointer) return
    drag.current = null
    window.clearTimeout(hold.current)
    if (!d.moved) return
    swallow.current = true
    setLive(null)
    onChange({ ...spot, ...dropLauncher(d.x, d.y, area) })
  }

  if (tucked) {
    const left = spot.side === 'left'
    return (
      <button
        ref={focusRef}
        type="button"
        onClick={() => tuck(false)}
        aria-label="Show Muley"
        title="Show Muley"
        // On the left, against the page's edge: beside a docked sidebar, not under it.
        style={{ top: home.y + (SIZE - TAB_HEIGHT) / 2, ...(left ? { left: area.left } : null) }}
        className={`fixed z-[54] flex h-14 w-7 cursor-pointer items-center overflow-hidden bg-white ring-2 ${tone.launcherRing} transition-[width] duration-150 hover:w-10 focus:outline-none focus-visible:w-10 focus-visible:ring-4 ${tone.launcherFocus} motion-reduce:transition-none print:hidden ${left ? 'justify-end rounded-r-2xl' : 'right-0 justify-start rounded-l-2xl'}`}
      >
        <MuleyAvatar size={36} framed={false} className={`pointer-events-none ${left ? 'mr-0.5' : 'ml-0.5'}`} />
      </button>
    )
  }

  const at = live ?? home
  return (
    <div
      ref={wrap}
      style={{ left: at.x, top: at.y }}
      className={`group fixed z-[54] h-16 w-16 print:hidden ${live ? '' : 'transition-[left,top] duration-200 ease-out motion-reduce:transition-none'}`}
    >
      <button
        ref={focusRef}
        type="button"
        data-tour="muley.launcher"
        onClick={(e) => {
          const swallowed = swallow.current
          swallow.current = false
          // Only a pointer's click follows a drag or a long press: Enter, Space or a screen reader (detail 0) always open it.
          if (swallowed && e.detail > 0) {
            e.preventDefault()
            return
          }
          onOpen()
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={(e) => {
          if (e.target === e.currentTarget) end(e)
        }}
        // A long press on a touch screen shows the ×, not the browser's menu.
        // (A right click never starts a drag, so it still gets the menu.)
        onContextMenu={(e) => {
          if (drag.current) e.preventDefault()
        }}
        aria-label="Open Muley"
        aria-expanded={false}
        title="Ask Muley. Drag to move it."
        className={`flex h-16 w-16 touch-none select-none items-center justify-center rounded-full bg-white ring-2 ${tone.launcherRing} [-webkit-touch-callout:none] focus:outline-none focus-visible:ring-4 ${tone.launcherFocus} ${live ? 'cursor-grabbing scale-105' : 'cursor-pointer transition-transform hover:scale-105'}`}
      >
        <MuleyAvatar size={50} framed={false} className="pointer-events-none" />
      </button>
      {live ? null : (
        <button
          type="button"
          onClick={() => tuck(true)}
          aria-label="Hide Muley"
          title="Hide Muley"
          className={`absolute right-0 top-0 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-slate-700 text-white shadow ring-[1.5px] ring-white transition-opacity duration-150 before:absolute before:-inset-2.5 before:content-[''] hover:bg-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300 ${armed ? 'opacity-100' : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100'}`}
        >
          <XMarkIcon className="h-2.5 w-2.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
