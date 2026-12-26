// The mouse and the finger over the library, as one state machine: a press on
// empty space draws a box, a press on something drags it to a folder, a long
// press by touch starts selecting and then runs over what the finger passes.
//
// One machine and not a drag library, because the box and the drag begin with
// the same press, only the rows on screen exist, and folders open under the
// pointer mid-drag. Files from the computer arrive as the browser's own drag
// events (useFileDrop); nothing in here ever raises one, so the two can't mix.
'use client'

import { useCallback, useEffect, useRef, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { boxOf, cellsIn, type Layout } from '@/lib/media/grid'

const SLOP = 5
const TOUCH_SLOP = 10
const HOLD_MS = 420
const HOVER_OPEN_MS = 600
/** How near the edge the page starts to scroll, and how fast at most, in pixels a frame. */
const EDGE = 70
const SPEED = 22

type Mode = 'press' | 'box' | 'drag' | 'touch'
interface Gesture {
  mode: Mode
  pointer: number
  x: number
  y: number
  /** In the grid's own coordinates, so scrolling stretches the box. */
  startX: number
  startY: number
  key: string | null
  startIndex: number
  add: boolean
  shape: string
  over: HTMLElement | null
  overAt: number
}

export interface PointerActions {
  /** The box's cells, or the run under the finger. `add` keeps what was selected before. */
  onTouched: (cells: number[], phase: 'start' | 'move', add: boolean) => void
  /** Esc, or the browser took the pointer: back to what was selected before. */
  onTouchedCancel: () => void
  /** Returns false when it can't be dragged from here. */
  onDragStart: (key: string) => boolean
  canDrop: (folder: string) => boolean
  onDrop: (folder: string) => void
  onDragEnd: () => void
  onHoverOpen: (folder: string) => void
}

const CONTROLS = 'button, a, input, textarea, select, [role="menu"], [data-still]'

export function usePointer(layout: Layout, actions: PointerActions) {
  const grid = useRef<HTMLDivElement>(null)
  const boxEl = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLDivElement>(null)
  const live = useRef({ layout, actions })
  useEffect(() => { live.current = { layout, actions } })
  const gesture = useRef<Gesture | null>(null)
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const frame = useRef(0)
  /** The click after a drag, a box or a long press isn't one. */
  const swallow = useRef(false)
  const lastType = useRef('mouse')

  const place = (x: number, y: number) => {
    const at = grid.current!.getBoundingClientRect()
    return { x: x - at.left, y: y - at.top }
  }

  const light = (g: Gesture, el: HTMLElement | null) => {
    if (g.over === el) return
    g.over?.removeAttribute('data-over')
    el?.setAttribute('data-over', 'true')
    g.over = el
    g.overAt = performance.now()
  }

  const finish = useCallback((how: 'drop' | 'cancel') => {
    const g = gesture.current
    gesture.current = null
    clearTimeout(hold.current)
    cancelAnimationFrame(frame.current)
    if (!g) return
    const to = g.over?.dataset.drop
    light(g, null)
    if (boxEl.current) boxEl.current.style.display = 'none'
    document.documentElement.removeAttribute('data-media-drag')
    if (g.mode === 'press') return
    swallow.current = true
    if (g.mode === 'drag') {
      if (how === 'drop' && to !== undefined) live.current.actions.onDrop(to)
      live.current.actions.onDragEnd()
    } else if (how === 'cancel') live.current.actions.onTouchedCancel()
  }, [])

  /** Once a frame while something is going on: follow the pointer, scroll at the edges. */
  const tick = useCallback(function again() {
    const g = gesture.current
    if (!g || g.mode === 'press' || !grid.current) return
    const { layout: now, actions: act } = live.current
    const pull = (at: number, from: number, to: number) => (at < from + EDGE ? -Math.min(1, (from + EDGE - at) / EDGE) : at > to - EDGE ? Math.min(1, (at - to + EDGE) / EDGE) : 0)

    const under = g.mode === 'drag' ? (document.elementFromPoint(g.x, g.y) as HTMLElement | null) : null
    const inside = under?.closest<HTMLElement>('[data-scroll]')
    if (inside) {
      const r = inside.getBoundingClientRect()
      const by = pull(g.y, r.top - EDGE / 2, r.bottom + EDGE / 2)
      if (by) inside.scrollTop += by * SPEED * 0.5
    } else {
      // Under the bar at the top, which is 80 pixels high.
      const by = pull(g.y, 80, window.innerHeight)
      if (by) window.scrollBy(0, by * SPEED)
    }

    if (g.mode === 'drag') {
      if (ghost.current) ghost.current.style.transform = `translate(${g.x + 14}px, ${g.y + 10}px)`
      const target = under?.closest<HTMLElement>('[data-drop]') ?? null
      light(g, target && act.canDrop(target.dataset.drop!) ? target : null)
      const closed = under?.closest<HTMLElement>('[data-closed]')
      if (closed && g.over === closed && performance.now() - g.overAt > HOVER_OPEN_MS) act.onHoverOpen(closed.dataset.closed!)
    } else {
      const at = place(g.x, g.y)
      let cells: number[]
      if (g.mode === 'box') {
        const box = { left: Math.min(g.startX, at.x), right: Math.max(g.startX, at.x), top: Math.min(g.startY, at.y), bottom: Math.max(g.startY, at.y) }
        const el = boxEl.current
        if (el) Object.assign(el.style, { display: 'block', left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px` })
        cells = cellsIn(now, box)
      } else {
        // The cell under the finger, or the nearest one in its row.
        const [here] = cellsIn(now, { left: at.x, right: at.x + 1, top: at.y, bottom: at.y + 1 })
        const end = here ?? cellsIn(now, { left: 0, right: Math.max(1, at.x), top: at.y, bottom: at.y + 1 }).pop()
        if (end === undefined) cells = []
        else {
          const [a, b] = [Math.min(end, g.startIndex), Math.max(end, g.startIndex)]
          cells = Array.from({ length: b - a + 1 }, (_, i) => a + i)
        }
      }
      const shape = `${cells.length}:${cells[0]}:${cells[cells.length - 1]}`
      if (shape !== g.shape && (g.mode === 'box' || cells.length > 0)) {
        g.shape = shape
        act.onTouched(cells, 'move', g.add)
      }
    }
    frame.current = requestAnimationFrame(again)
  }, [])

  const begin = useCallback((g: Gesture, mode: Mode) => {
    g.mode = mode
    document.documentElement.setAttribute('data-media-drag', mode)
    frame.current = requestAnimationFrame(tick)
  }, [tick])

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const g = gesture.current
      if (!g || e.pointerId !== g.pointer) return
      const far = Math.hypot(e.clientX - g.x, e.clientY - g.y)
      if (g.mode === 'press') {
        if (e.pointerType === 'touch') {
          // Moved before the hold was up: it is a scroll.
          if (far > TOUCH_SLOP) finish('cancel')
          return
        }
        if (far < SLOP) return
        if (g.key === null) {
          live.current.actions.onTouched([], 'start', g.add)
          begin(g, 'box')
        } else if (live.current.actions.onDragStart(g.key)) begin(g, 'drag')
        else { finish('cancel'); return }
      }
      g.x = e.clientX
      g.y = e.clientY
    }
    const up = (e: PointerEvent) => {
      const g = gesture.current
      if (!g || e.pointerId !== g.pointer) return
      if (g.mode !== 'press') { cancelAnimationFrame(frame.current); tick() }
      finish('drop')
    }
    const cancel = (e: PointerEvent) => { if (gesture.current?.pointer === e.pointerId) finish('cancel') }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !gesture.current || gesture.current.mode === 'press') return
      e.preventDefault()
      e.stopPropagation()
      finish('cancel')
    }
    const blur = () => finish('cancel')
    // A finger that is selecting doesn't scroll the page.
    const still = (e: TouchEvent) => { if (gesture.current?.mode === 'touch') e.preventDefault() }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key, true)
    window.addEventListener('blur', blur)
    document.addEventListener('touchmove', still, { passive: false })
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('blur', blur)
      document.removeEventListener('touchmove', still)
      finish('cancel')
    }
  }, [begin, finish, tick])

  const onPointerDown = useCallback((e: ReactPointerEvent) => {
    lastType.current = e.pointerType
    swallow.current = false
    if (!e.isPrimary || e.button !== 0 || !grid.current || gesture.current) return
    const target = e.target as HTMLElement
    if (target.closest(CONTROLS)) return
    const cell = target.closest<HTMLElement>('[data-key]')
    const at = place(e.clientX, e.clientY)
    const g: Gesture = {
      mode: 'press', pointer: e.pointerId, x: e.clientX, y: e.clientY, startX: at.x, startY: at.y, key: cell?.dataset.key ?? null,
      startIndex: Number(cell?.dataset.index ?? -1), add: e.ctrlKey || e.metaKey || e.shiftKey, shape: '', over: null, overAt: 0,
    }
    if (e.pointerType === 'touch') {
      if (g.key === null) return
      gesture.current = g
      clearTimeout(hold.current)
      hold.current = setTimeout(() => {
        if (gesture.current !== g || g.mode !== 'press') return
        navigator.vibrate?.(10)
        live.current.actions.onTouched([], 'start', true)
        begin(g, 'touch')
      }, HOLD_MS)
      return
    }
    gesture.current = g
  }, [begin])

  /** Whether this click is one, and by what. */
  const readClick = useCallback((e: MouseEvent): 'mouse' | 'touch' | null => {
    if (swallow.current) {
      swallow.current = false
      // Enter, Space or a screen reader (detail 0) never follow a drag.
      if (e.detail > 0) return null
    }
    return lastType.current === 'touch' ? 'touch' : 'mouse'
  }, [])

  /** Scrolls so that a cell is in view. */
  const reveal = useCallback((index: number, middle = false) => {
    const cell = boxOf(live.current.layout, index)
    if (!cell || !grid.current) return
    const top = grid.current.getBoundingClientRect().top
    const [from, to] = [160, window.innerHeight - 100]
    if (middle) window.scrollBy(0, top + (cell.top + cell.bottom) / 2 - (from + to) / 2)
    else if (top + cell.top < from) window.scrollBy(0, top + cell.top - from)
    else if (top + cell.bottom > to) window.scrollBy(0, top + cell.bottom - to)
  }, [])

  return { grid, boxEl, ghost, onPointerDown, readClick, reveal, touching: useCallback(() => lastType.current === 'touch', []) }
}
