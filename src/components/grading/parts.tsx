// The Grading page's small pieces: its boxes, inputs and problem lines.

import type { ReactNode } from 'react'
import { ExclamationCircleIcon } from '@heroicons/react/20/solid'

export const gradingInput =
  'h-10 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 transition-colors placeholder:text-slate-400 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 lg:h-9'
export const gradingSelect = `${gradingInput} cursor-pointer pr-8`
export const quietButton =
  'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-accent transition-colors hover:bg-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-40 lg:h-9'
export const smallIconButton =
  'inline-flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-fill hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-30 lg:h-9'

export function GradingSection({ id, title, lead, aside, children }: { id: string; title: string; lead?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 border-t border-line pt-6 first:border-t-0 first:pt-0">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={`${id}-heading`} className="font-display text-lg font-semibold text-slate-900">{title}</h2>
          {lead && <p className="mt-0.5 max-w-[68ch] text-sm text-slate-600">{lead}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** What has to be put right, in words, where it is. */
export function Problems({ messages }: { messages: string[] }) {
  if (messages.length === 0) return null
  return (
    <ul className="mt-3 space-y-1.5 rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-800" role="alert">
      {messages.map((m) => (
        <li key={m} className="flex gap-2">
          <ExclamationCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
          <span>{m}</span>
        </li>
      ))}
    </ul>
  )
}
