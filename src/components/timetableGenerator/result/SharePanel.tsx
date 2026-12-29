'use client'
// "Share with staff": a read-only link, copied for you. One link per timetable for the visit, so
// pressing again doesn't make another. "Stop sharing" asks first, then turns the link off; sharing
// again makes a new link. The steps are lib/timetable/shareLink.ts.

import { useEffect, useId, useReducer, useRef, useState } from 'react'
import { inputClass } from '@/components/shared/modalKit'
import { NO_LINKS, shareLinks, shareView } from '@/lib/timetable/shareLink'
import type { TimetableSetup } from '@/lib/timetable/types'
import { trackTimetable } from '../analytics'
import { SHARE, thingOf } from '../copy'
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY } from '../FlowBar'
import { copyText } from './files'

type Result<T> = { ok: true; value: T } | { ok: false; message: string }

const STOP =
  'inline-flex min-h-10 cursor-pointer items-center justify-center rounded-[10px] px-3 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2'

export interface SharePopoverProps {
  inputId: string
  /** "timetable", or "schedule" for a camp. */
  thing: string
  url: string | null
  copied: boolean
  busy: 'making' | 'stopping' | null
  error: string | null
  /** "Turn this link off?" is showing. */
  asking: boolean
  /** The link was just turned off. */
  turnedOff: boolean
  /** Stop sharing is offered only where a link can be turned off. */
  canStop: boolean
  onCopy: () => void
  onStop: () => void
  onKeep: () => void
  onTurnOff: () => void
  onClose: () => void
}

/** What the open panel shows: the link and its buttons, the question, or "Link turned off." */
export function SharePopover({
  inputId, thing, url, copied, busy, error, asking, turnedOff, canStop, onCopy, onStop, onKeep, onTurnOff, onClose,
}: SharePopoverProps) {
  const said = asking
    ? SHARE.stopAsk
    : turnedOff
      ? SHARE.stopped
      : url
        ? copied ? SHARE.copied(thing) : SHARE.copyThis(thing)
        : busy === 'making' ? SHARE.working : null
  return (
    <div className="absolute right-0 z-20 mt-1.5 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2.5 rounded-xl border border-line bg-white p-3.5 shadow-lg">
      <div aria-live="polite" className="flex flex-col gap-1.5 text-sm leading-snug text-slate-700">
        {said && <p className={asking ? 'text-rose-900' : undefined}>{said}</p>}
        {error && <p role="alert" className="text-rose-700">{error}</p>}
      </div>
      {url && (
        <>
          <label htmlFor={inputId} className="sr-only">{SHARE.link}</label>
          <input id={inputId} readOnly value={url} onFocus={(e) => e.target.select()} className={`${inputClass} text-[13px]`} />
        </>
      )}
      {asking ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy !== null} onClick={onTurnOff} className={BTN_DANGER}>
            {busy === 'stopping' ? SHARE.stopping : SHARE.stopYes}
          </button>
          <button type="button" disabled={busy !== null} onClick={onKeep} className={BTN_SECONDARY}>{SHARE.stopNo}</button>
        </div>
      ) : (
        busy === null && (
          <div className="flex flex-wrap gap-2">
            {url && (
              <button type="button" className={BTN_SECONDARY} onClick={onCopy}>
                {copied ? SHARE.copiedShort : SHARE.copy}
              </button>
            )}
            {url && canStop && <button type="button" className={STOP} onClick={onStop}>{SHARE.stop}</button>}
            <button type="button" className={BTN_SECONDARY} onClick={onClose}>{SHARE.close}</button>
          </div>
        )
      )}
    </div>
  )
}

export default function SharePanel({
  scheduleId, template, lessons, share, unshare,
}: {
  scheduleId: string
  template: TimetableSetup['template']
  /** How many lessons it has, for the analytics count. */
  lessons: number
  share: (scheduleId: string) => Promise<Result<{ url: string }>>
  /** Turns the link off. Without it there is no Stop sharing. */
  unshare?: (scheduleId: string) => Promise<Result<unknown>>
}) {
  const id = useId()
  const [state, dispatch] = useReducer(shareLinks, NO_LINKS)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<'making' | 'stopping' | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const { url, asking, turnedOff } = shareView(state, scheduleId)
  const thing = thingOf(template)

  useEffect(() => {
    if (!open) return
    const shut = () => {
      setOpen(false)
      dispatch({ type: 'close' })
    }
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) shut()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') shut()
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
    dispatch({ type: 'keep' })
    if (url) {
      setCopied(await copyText(url))
      return
    }
    setBusy('making')
    const out = await share(scheduleId)
    setBusy(null)
    if (!out.ok || !out.value?.url) return setError(out.ok ? SHARE.failed : out.message)
    dispatch({ type: 'made', scheduleId, url: out.value.url })
    setCopied(await copyText(out.value.url))
    trackTimetable('tt_share', template, { lessons })
  }

  const turnOff = async () => {
    if (!unshare || busy) return
    setError(null)
    setBusy('stopping')
    const out = await unshare(scheduleId)
    setBusy(null)
    if (!out.ok) return setError(out.message)
    setCopied(false)
    dispatch({ type: 'turnedOff', scheduleId })
  }

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => void start()} disabled={busy !== null} aria-expanded={open} className={`${BTN_PRIMARY} min-h-10 text-sm`}>
        {busy === 'making' ? SHARE.working : SHARE.button}
      </button>
      {open && (busy || url || error || turnedOff) && (
        <SharePopover
          inputId={id}
          thing={thing}
          url={url}
          copied={copied}
          busy={busy}
          error={error}
          asking={asking}
          turnedOff={turnedOff}
          canStop={!!unshare}
          onCopy={async () => setCopied(await copyText(url ?? ''))}
          onStop={() => {
            setError(null)
            dispatch({ type: 'stop', scheduleId })
          }}
          onKeep={() => {
            setError(null)
            dispatch({ type: 'keep' })
          }}
          onTurnOff={() => void turnOff()}
          onClose={() => {
            setOpen(false)
            dispatch({ type: 'close' })
          }}
        />
      )}
    </div>
  )
}
