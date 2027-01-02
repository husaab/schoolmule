// The ? in the student portal's top bar: their tours (students have no What's
// New and no Help and contact page). Their welcome tour's last step points
// here (data-tour="help.tours"). Gone in a "View as" preview.
'use client'
import { useEffect, useRef, useState } from 'react'
import { QuestionMarkCircleIcon } from '@heroicons/react/24/outline'
import { allTours, isOfferable, listForMenu } from '@/lib/tours'
import { useTourStore } from '@/store/useTourStore'
import { useUserStore } from '@/store/useUserStore'
import { TourRows } from './TourList'
import { tourTone } from './tourTone'
import { useTourCtx } from './useTourCtx'

export default function ToursButton() {
  const ctx = useTourCtx()
  const progress = useTourStore((s) => s.progress)
  const tone = tourTone(useUserStore((s) => s.user.role))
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

  if (ctx.impersonating) return null
  const entries = listForMenu(ctx, progress, allTours())
  // A dot only for a tour they haven't seen yet (a paused one has its own Resume pill).
  const waiting = entries.some((m) => m.status === 'new' && isOfferable(m.def, ctx, progress[m.def.id]))

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        data-tour="help.tours"
        onClick={() => setOpen((v) => !v)}
        aria-label="Tours"
        aria-expanded={open}
        title="Tours"
        className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-lg text-slate-600 transition-colors hover:bg-fill hover:text-slate-900"
      >
        <QuestionMarkCircleIcon className="h-6 w-6" />
        {waiting && <span className={`absolute right-2 top-2 h-2 w-2 rounded-full ring-2 ring-white ${tone.dot}`} />}
      </button>
      {open && (
        <div className="fixed inset-x-2 top-14 z-[57] rounded-2xl border border-line bg-white p-1.5 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1 sm:w-[340px]">
          <p className="px-2.5 pb-1 pt-1.5 text-xs text-slate-500">{entries.length ? 'Tours' : 'No tours for you yet.'}</p>
          <TourRows onStart={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}
