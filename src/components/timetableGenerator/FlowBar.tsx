'use client'
// The row above the timetable, Nothing fits and After 3: the school's name, the free-timetable
// counter (free page only) and the screen's own buttons. Plus the button looks those screens share.

import type { ReactNode } from 'react'
import { runsLeftLabel } from '@/lib/timetable/swapUi'

const FOCUS = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2'

/** The one main action: cyan, white words. */
export const BTN_PRIMARY = `inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-accent px-4 text-[15px] font-medium text-on-accent transition-colors hover:bg-accent-strong disabled:cursor-wait disabled:opacity-70 ${FOCUS}`
/** A quiet action: white with a hairline. */
export const BTN_SECONDARY = `inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`
/** A second action that still matters: cyan outline. */
export const BTN_OUTLINE = `inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-accent bg-white px-3.5 text-sm font-medium text-accent transition-colors hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`
/** The yes of a confirm that takes something away: red, white words. */
export const BTN_DANGER = `inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-rose-700 px-3.5 text-sm font-medium text-white transition-colors hover:bg-rose-800 disabled:cursor-wait disabled:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2`
/** A link-like button in the brand colour. */
export const BTN_LINK = `inline-flex min-h-10 cursor-pointer items-center self-start rounded-md text-[15px] font-medium text-accent underline-offset-4 hover:underline ${FOCUS}`

export function RunsPill({ runsLeft, still = false }: { runsLeft: number; still?: boolean }) {
  const none = runsLeft <= 0
  return (
    <span
      className={`inline-flex min-h-8 items-center rounded-full px-3 text-sm font-medium ${
        none ? 'bg-fill text-slate-600' : 'border border-cyan-200 bg-cyan-50 text-accent'
      }`}
    >
      {runsLeftLabel(runsLeft, { still })}
    </span>
  )
}

export default function FlowBar({
  school, runsLeft, still, children,
}: {
  school?: string
  /** Shown on the free page only; leave it out inside SchoolMule. */
  runsLeft?: number
  still?: boolean
  children?: ReactNode
}) {
  if (!school && runsLeft === undefined && !children) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4 print:hidden">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        {school && <span className="truncate text-[15px] font-medium text-slate-700">{school}</span>}
        {runsLeft !== undefined && <RunsPill runsLeft={runsLeft} still={still} />}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
