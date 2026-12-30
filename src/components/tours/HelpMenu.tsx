// src/components/tours/HelpMenu.tsx
// Help: every tour for this person (start, resume, replay) plus the Help and
// contact page. A row in the sidebar (variant "row"), and a ? button in
// the phone's bar and the student portal ("icon"). The welcome tour's last
// step points here (data-tour="help.tours"). In a "View as" preview there are
// no tours: the row keeps the link, the button goes.
'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { QuestionMarkCircleIcon } from '@heroicons/react/24/outline'
import { CheckIcon, PlayIcon } from '@heroicons/react/24/solid'
import { allTours, isOfferable, listForMenu, type MenuEntry } from '@/lib/tours'
import { useTourStore } from '@/store/useTourStore'
import { useUserStore } from '@/store/useUserStore'
import { tourTone } from './tourTone'
import { useTourCtx } from './useTourCtx'
import SidebarPopover from '@/components/sidebar/SidebarPopover'
import { rowClass, RowIconTile } from '@/components/sidebar/rows'
import { areaOf } from '@/components/shell/areas'

const PAGE = '/support'

const statusLabel = (m: MenuEntry) =>
  m.status === 'done' ? 'Done' : m.status === 'in_progress' ? `Step ${m.stepIndex + 1} of ${m.stepCount}` : 'New'

interface HelpMenuProps {
  /** Off where there is no Help and contact page (the student portal). */
  supportLink?: boolean
  variant?: 'icon' | 'row'
}

export default function HelpMenu({ supportLink = true, variant = 'icon' }: HelpMenuProps) {
  const ctx = useTourCtx()
  const progress = useTourStore((s) => s.progress)
  const dispatch = useTourStore((s) => s.dispatch)
  const role = useUserStore((s) => s.user.role)
  const tone = tourTone(role)
  const onPage = usePathname() === PAGE

  const entries = ctx.impersonating ? null : listForMenu(ctx, progress, allTours())
  // A dot only for a tour they haven't seen yet (a paused one has its own Resume pill).
  const waiting = entries?.some((m) => m.status === 'new' && isOfferable(m.def, ctx, progress[m.def.id])) ?? false

  const body = (close: () => void) => (
    <HelpBody
      entries={entries}
      supportLink={supportLink}
      tone={tone}
      onClose={close}
      onStart={(m) => {
        close()
        dispatch({ t: 'START', tourId: m.def.id, from: m.status === 'in_progress' ? m.stepIndex : 0 })
      }}
    />
  )

  if (variant === 'row') {
    return (
      <SidebarPopover
        label="Help and tours"
        width={340}
        trigger={(props) => (
          <button {...props} data-tour="help.tours" data-tone={areaOf(PAGE)?.tone} className={rowClass(onPage)}>
            <RowIconTile path={PAGE} icon={QuestionMarkCircleIcon} />
            <span className="min-w-0 flex-1 truncate">Help</span>
            {waiting && <span className={`h-2 w-2 shrink-0 rounded-full bg-(--side-badge)`}><span className="sr-only">New tour</span></span>}
          </button>
        )}
      >
        {body}
      </SidebarPopover>
    )
  }
  return entries ? <HelpButton waiting={waiting} dot={tone.dot}>{body}</HelpButton> : null
}

function HelpButton({ waiting, dot, children }: { waiting: boolean; dot: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Handled: a running tour doesn't also pause on this Escape.
      e.preventDefault()
      setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        data-tour="help.tours"
        onClick={() => setOpen((v) => !v)}
        aria-label="Help and tours"
        aria-expanded={open}
        title="Help and tours"
        className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-lg text-slate-600 transition-colors hover:bg-fill hover:text-slate-900"
      >
        <QuestionMarkCircleIcon className="h-6 w-6" />
        {waiting && <span className={`absolute right-2 top-2 h-2 w-2 rounded-full ring-2 ring-white ${dot}`} />}
      </button>
      {open && (
        <div className="fixed inset-x-2 top-14 z-[57] rounded-2xl border border-line bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1 sm:w-[340px]">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

interface HelpBodyProps {
  /** Null in a "View as" preview: the link only. */
  entries: MenuEntry[] | null
  supportLink: boolean
  tone: ReturnType<typeof tourTone>
  onStart: (m: MenuEntry) => void
  onClose: () => void
}

function HelpBody({ entries, supportLink, tone, onStart, onClose }: HelpBodyProps) {
  return (
    <div className="p-1.5">
      {supportLink && (
        <Link href={PAGE} onClick={onClose} className="flex min-h-10 items-center rounded-lg px-2.5 text-sm text-slate-900 transition-colors hover:bg-fill">Help and contact</Link>
      )}
      {supportLink && entries && <div className="mx-2.5 my-1.5 border-t border-line" />}
      {entries && <p className="px-2.5 pb-1 pt-1.5 text-xs text-slate-500">{entries.length ? 'Tours' : 'No tours for you yet.'}</p>}
      {entries?.map((m) => (
        <button key={m.def.id} type="button" onClick={() => onStart(m)} className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-fill">
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${m.status === 'done' ? 'bg-fill text-slate-500' : `${tone.soft} ${tone.softText}`}`}>
            {m.status === 'done' ? <CheckIcon className="h-4 w-4" /> : <PlayIcon className="h-3.5 w-3.5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-slate-900">{m.def.offer.title}</span>
            <span className="block text-xs text-slate-500">
              {m.status === 'done' ? 'Replay' : m.status === 'in_progress' ? 'Resume' : 'Start'} · {m.stepCount} steps
            </span>
          </span>
          <span className={`shrink-0 text-xs font-medium ${m.status === 'done' ? 'text-slate-500' : tone.softText}`}>{statusLabel(m)}</span>
        </button>
      ))}
    </div>
  )
}
