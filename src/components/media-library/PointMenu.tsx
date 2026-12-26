// A menu at a point: right-click, or an item's three-dot button.
'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'

export interface MenuItem {
  key: string
  label: string
  icon: ComponentType<{ className?: string }>
  onSelect: () => void
  danger?: boolean
  /** Why it can't be used now. */
  off?: string | null
  shortcut?: string
}
/** Groups are set apart by a line. */
export interface MenuAt { x: number; y: number; label: string; groups: MenuItem[][] }

export default function PointMenu({ menu, onClose }: { menu: MenuAt; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)

  // Whole on the screen, wherever it was asked for.
  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = ref.current!
    setAt({ left: Math.max(8, Math.min(menu.x, window.innerWidth - w - 8)), top: Math.max(8, menu.y + h + 8 > window.innerHeight ? Math.min(menu.y - h, window.innerHeight - h - 8) : menu.y) })
  }, [menu])
  useEffect(() => {
    if (at) ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [at])
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    document.addEventListener('pointerdown', away, true)
    window.addEventListener('scroll', onClose, { passive: true })
    window.addEventListener('resize', onClose)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      window.removeEventListener('scroll', onClose)
      window.removeEventListener('resize', onClose)
      if (before?.isConnected && document.activeElement === document.body) before.focus({ preventScroll: true })
    }
  }, [onClose])

  const key = (e: KeyboardEvent) => {
    const all = [...ref.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    const now = all.indexOf(document.activeElement as HTMLElement)
    const to = { ArrowDown: (now + 1) % all.length, ArrowUp: (now - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key]
    if (to !== undefined) all[to]?.focus()
    else if (e.key === 'Escape' || e.key === 'Tab') onClose()
    else if (e.key !== 'Enter' && e.key !== ' ') return
    if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault()
    e.stopPropagation()
  }

  return createPortal(
    <div
      ref={ref} role="menu" aria-label={menu.label} onKeyDown={key} onContextMenu={(e) => e.preventDefault()}
      style={at ?? { left: 0, top: 0, visibility: 'hidden' }}
      className="fixed z-[55] max-h-[calc(100dvh-16px)] w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
    >
      <p className="truncate px-3 pb-1 pt-1.5 text-xs font-medium text-slate-500">{menu.label}</p>
      {menu.groups.filter((g) => g.length > 0).map((group, i) => (
        <div key={group[0].key} role="group" className={i > 0 ? 'mt-1 border-t border-slate-100 pt-1' : ''}>
          {group.map((item) => (
            <button
              key={item.key} type="button" role="menuitem" aria-disabled={Boolean(item.off)} title={item.off ?? undefined}
              onClick={() => { if (item.off) return; onClose(); item.onSelect() }}
              className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm focus:outline-none ${item.off ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'} ${
                item.danger ? 'text-rose-700 hover:bg-rose-50 focus:bg-rose-50' : 'text-slate-700 hover:bg-slate-100 focus:bg-slate-100'}`}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1">{item.label}{item.off && <span className="block text-xs">{item.off}</span>}</span>
              {item.shortcut && <kbd className="hidden font-sans text-xs text-slate-400 lg:inline">{item.shortcut}</kbd>}
            </button>
          ))}
        </div>
      ))}
    </div>,
    document.body,
  )
}
