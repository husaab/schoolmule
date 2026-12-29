'use client'
// "Share with staff": a read-only link, copied for you. One link per timetable for the visit, so
// pressing again doesn't make another.

import { useEffect, useId, useRef, useState } from 'react'
import { inputClass } from '@/components/shared/modalKit'
import type { TimetableSetup } from '@/lib/timetable/types'
import { trackTimetable } from '../analytics'
import { SHARE, thingOf } from '../copy'
import { BTN_PRIMARY, BTN_SECONDARY } from '../FlowBar'
import { copyText } from './files'

export default function SharePanel({
  scheduleId, template, lessons, share,
}: {
  scheduleId: string
  template: TimetableSetup['template']
  /** How many lessons it has, for the analytics count. */
  lessons: number
  share: (scheduleId: string) => Promise<{ ok: true; value: { url: string } } | { ok: false; message: string }>
}) {
  const id = useId()
  const [links, setLinks] = useState<Record<string, string>>({})
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const url = links[scheduleId]
  const thing = thingOf(template)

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

  const start = async () => {
    setError(null)
    setOpen(true)
    if (url) {
      setCopied(await copyText(url))
      return
    }
    setBusy(true)
    const out = await share(scheduleId)
    setBusy(false)
    if (!out.ok || !out.value?.url) return setError(out.ok ? SHARE.failed : out.message)
    setLinks((l) => ({ ...l, [scheduleId]: out.value.url }))
    setCopied(await copyText(out.value.url))
    trackTimetable('tt_share', template, { lessons })
  }

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => void start()} disabled={busy} aria-expanded={open} className={`${BTN_PRIMARY} min-h-10 text-sm`}>
        {busy ? SHARE.working : SHARE.button}
      </button>
      {open && (busy || url || error) && (
        <div className="absolute right-0 z-20 mt-1.5 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2.5 rounded-xl border border-line bg-white p-3.5 shadow-lg">
          <div aria-live="polite" className="text-sm leading-snug text-slate-700">
            {error ? <p role="alert" className="text-rose-700">{error}</p> : url ? <p>{copied ? SHARE.copied(thing) : SHARE.copyThis(thing)}</p> : <p>{SHARE.working}</p>}
          </div>
          {url && (
            <>
              <label htmlFor={id} className="sr-only">{SHARE.link}</label>
              <input id={id} readOnly value={url} onFocus={(e) => e.target.select()} className={`${inputClass} text-[13px]`} />
            </>
          )}
          {!busy && (
            <div className="flex gap-2">
              {url && (
                <button type="button" className={BTN_SECONDARY} onClick={async () => setCopied(await copyText(url))}>
                  {copied ? SHARE.copiedShort : SHARE.copy}
                </button>
              )}
              <button type="button" className={BTN_SECONDARY} onClick={() => setOpen(false)}>{SHARE.close}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
