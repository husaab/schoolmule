'use client'
// "Download Excel or PDF": the backend makes the file for the view on screen (by class, teacher or
// room). Works after the free timetables are used up, too. The button shows two plain buttons (not
// an ARIA menu, which would need arrow keys): Tab reaches them, Escape or a click outside closes.

import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { ExportOptions } from '@/services/timetableService'
import { trackTimetable } from '../analytics'
import { EXPORT } from '../copy'
import { BTN_SECONDARY } from '../FlowBar'
import { downloadBlob, fileName } from './files'
import type { TimetableSetup } from '@/lib/timetable/types'

export default function ExportMenu({
  scheduleId, view, by, title, template, exportFile,
}: {
  scheduleId: string
  view: ExportOptions['view']
  /** The view in the template's words: "class", "teacher", "room". */
  by: string
  title: string
  template: TimetableSetup['template']
  exportFile: (scheduleId: string, options: ExportOptions) => Promise<{ ok: true; value: Blob } | { ok: false; message: string }>
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<ExportOptions['format'] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const get = async (format: ExportOptions['format']) => {
    if (busy) return
    setBusy(format)
    setError(null)
    const out = await exportFile(scheduleId, { format, view })
    setBusy(null)
    if (!out.ok) return setError(out.message || EXPORT.failed)
    downloadBlob(out.value, fileName(title, by, format))
    trackTimetable('tt_export', template, { [format]: 1 })
    setOpen(false)
  }

  const item = 'flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm text-slate-900 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-60'

  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)} className={BTN_SECONDARY}>
        {EXPORT.button}
        <ChevronDown className="size-4" aria-hidden />
      </button>
      {open && (
        <div id={panelId} role="group" aria-label={EXPORT.menu} className="absolute right-0 z-20 mt-1.5 w-64 rounded-xl border border-line bg-white p-1.5 shadow-lg">
          <button type="button" disabled={!!busy} onClick={() => void get('pdf')} className={item}>
            {busy === 'pdf' ? EXPORT.working : EXPORT.pdf(by)}
          </button>
          <button type="button" disabled={!!busy} onClick={() => void get('xlsx')} className={item}>
            {busy === 'xlsx' ? EXPORT.working : EXPORT.xlsx(by)}
          </button>
          <div aria-live="polite">{error && <p role="alert" className="px-3 py-2 text-sm text-rose-700">{error}</p>}</div>
        </div>
      )}
    </div>
  )
}
