// Every tour for this person: start, resume or replay. Staff find it on
// What's New, parents (who have no What's New) at the foot of Help and
// contact, and students behind the ? in their top bar (ToursButton). In a
// "View as" preview there are no tours.
'use client'
import { CheckIcon, PlayIcon } from '@heroicons/react/24/solid'
import PageSection from '@/components/shell/PageSection'
import { allTours, listForMenu, type MenuEntry } from '@/lib/tours'
import { useTourStore } from '@/store/useTourStore'
import { useUserStore } from '@/store/useUserStore'
import { tourTone } from './tourTone'
import { useTourCtx } from './useTourCtx'

const statusLabel = (m: MenuEntry) =>
  m.status === 'done' ? 'Done' : m.status === 'in_progress' ? `Step ${m.stepIndex + 1} of ${m.stepCount}` : 'New'

const actionLabel = (m: MenuEntry) => (m.status === 'done' ? 'Replay' : m.status === 'in_progress' ? 'Resume' : 'Start')

interface TourRowsProps {
  className?: string
  /** Runs as a tour starts (a menu closes). */
  onStart?: () => void
}

/** The rows alone, for a menu. */
export function TourRows({ className, onStart }: TourRowsProps) {
  const ctx = useTourCtx()
  const progress = useTourStore((s) => s.progress)
  const dispatch = useTourStore((s) => s.dispatch)
  const tone = tourTone(useUserStore((s) => s.user.role))

  return (
    <div className={className}>
      {listForMenu(ctx, progress, allTours()).map((m) => (
        <button
          key={m.def.id}
          type="button"
          onClick={() => {
            onStart?.()
            dispatch({ t: 'START', tourId: m.def.id, from: m.status === 'in_progress' ? m.stepIndex : 0 })
          }}
          className="flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-fill focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${m.status === 'done' ? 'bg-fill text-slate-500' : `${tone.soft} ${tone.softText}`}`}>
            {m.status === 'done' ? <CheckIcon className="h-4 w-4" /> : <PlayIcon className="h-3.5 w-3.5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-slate-900">{m.def.offer.title}</span>
            <span className="block text-xs text-slate-500">{actionLabel(m)} · {m.stepCount} steps</span>
          </span>
          <span className={`shrink-0 text-xs font-medium ${m.status === 'done' ? 'text-slate-500' : tone.softText}`}>{statusLabel(m)}</span>
        </button>
      ))}
    </div>
  )
}

/** How many tours this person has (none in a preview). */
export function useTourCount(): number {
  const ctx = useTourCtx()
  const progress = useTourStore((s) => s.progress)
  return listForMenu(ctx, progress, allTours()).length
}

/** The tours as a part of a page, under their own heading. Nothing when there are none. */
export default function TourList({ className }: { className?: string }) {
  if (useTourCount() === 0) return null
  return (
    <PageSection title="Tours" className={className}>
      <TourRows className="-mx-2.5 grid gap-x-6 sm:grid-cols-2" />
    </PageSection>
  )
}
