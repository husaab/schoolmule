'use client'
import { Printer } from 'lucide-react'
import { trackEvent } from '../film/filmEvents'

/** The one-page PDF, for a binder or a wall. No email asked for. */
export default function PrintChecklist() {
  return (
    <a
      href="/guides/new-school-records-checklist.pdf"
      target="_blank"
      rel="noopener"
      onClick={() => trackEvent('checklist_open')}
      className="mt-7 inline-flex min-h-12 items-center gap-2.5 rounded-full bg-white px-6 font-semibold text-ink ring-1 ring-hairline transition-[box-shadow] duration-200 ease-film hover:ring-slate-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30"
    >
      <Printer aria-hidden className="size-5 text-brand-ink" strokeWidth={1.75} />
      Open the page to print (PDF)
    </a>
  )
}
