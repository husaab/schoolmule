'use client'
// "Share with staff": a read-only link, copied for you. One link per timetable for the visit, so
// pressing again doesn't make another. "Stop sharing" asks first, then turns the link off; sharing
// again makes a new link. Every step, with the backend in it, is createShareFlow in
// lib/timetable/shareLink.ts (tested there); this file draws it and moves the keyboard.

import { useEffect, useId, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { inputClass } from '@/components/shared/modalKit'
import {
  createShareFlow, shareFlowView, type ShareFlowDeps, type ShareFlowView, type ShareReply, type ShareSaid,
} from '@/lib/timetable/shareLink'
import type { TimetableSetup } from '@/lib/timetable/types'
import { trackTimetable } from '../analytics'
import { SHARE, thingOf } from '../copy'
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY } from '../FlowBar'
import { copyText } from './files'

const STOP =
  'inline-flex min-h-10 cursor-pointer items-center justify-center rounded-[10px] px-3 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2'
/** Waiting, but still focusable, so the keyboard stays where it was while the backend answers. */
const WAITING = 'aria-disabled:cursor-wait aria-disabled:opacity-70'

type ButtonRef = RefObject<HTMLButtonElement | null>

export interface SharePopoverProps {
  inputId: string
  /** "timetable", or "schedule" for a camp. */
  thing: string
  view: ShareFlowView
  /** Stop sharing is offered only where a link can be turned off. */
  canStop: boolean
  /** Where the keyboard goes: Keep it when it asks, Stop sharing after Keep it, Close once it's off. */
  keepRef?: ButtonRef
  stopRef?: ButtonRef
  closeRef?: ButtonRef
  onCopy: () => void
  onStop: () => void
  onKeep: () => void
  onTurnOff: () => void
  onClose: () => void
}

const saidText = (said: ShareSaid, thing: string): string | null => {
  switch (said) {
    case 'asking': return SHARE.stopAsk
    case 'making': return SHARE.working
    case 'copied': return SHARE.copied(thing)
    case 'copyThis': return SHARE.copyThis(thing)
    case 'turnedOff': return SHARE.stopped
    default: return null
  }
}

/** What the open panel shows: the link and its buttons, the question, or "Link turned off." */
export function SharePopover({
  inputId, thing, view, canStop, keepRef, stopRef, closeRef, onCopy, onStop, onKeep, onTurnOff, onClose,
}: SharePopoverProps) {
  const { url, copied, busy, asking } = view
  const said = saidText(view.said, thing)
  const error = view.expired ? SHARE.expired : view.error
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
          <button type="button" aria-disabled={busy !== null || undefined} onClick={onTurnOff} className={`${BTN_DANGER} ${WAITING}`}>
            {busy === 'stopping' ? SHARE.stopping : SHARE.stopYes}
          </button>
          <button ref={keepRef} type="button" aria-disabled={busy !== null || undefined} onClick={onKeep} className={`${BTN_SECONDARY} ${WAITING}`}>
            {SHARE.stopNo}
          </button>
        </div>
      ) : (
        busy === null && (
          <div className="flex flex-wrap gap-2">
            {url && (
              <button type="button" className={BTN_SECONDARY} onClick={onCopy}>
                {copied ? SHARE.copiedShort : SHARE.copy}
              </button>
            )}
            {url && canStop && <button ref={stopRef} type="button" className={STOP} onClick={onStop}>{SHARE.stop}</button>}
            <button ref={closeRef} type="button" className={BTN_SECONDARY} onClick={onClose}>{SHARE.close}</button>
          </div>
        )
      )}
    </div>
  )
}

export interface SharePanelProps {
  scheduleId: string
  template: TimetableSetup['template']
  /** How many lessons it has, for the analytics count. */
  lessons: number
  share: (scheduleId: string) => Promise<ShareReply<{ url: string }>>
  /** Turns the link off. Without it there is no Stop sharing. */
  unshare?: (scheduleId: string) => Promise<ShareReply<unknown>>
  /** The free workspace's session ended: ask for the email again. */
  onExpired?: () => void
}

const depsOf = ({ share, unshare, template, lessons, onExpired }: SharePanelProps): ShareFlowDeps => ({
  share,
  unshare,
  copy: copyText,
  onShared: () => trackTimetable('tt_share', template, { lessons }),
  onExpired: () => onExpired?.(),
  failed: SHARE.failed,
})

export default function SharePanel(props: SharePanelProps) {
  const { scheduleId, template, unshare } = props
  const id = useId()
  const [flow] = useState(() => createShareFlow(depsOf(props)))
  useEffect(() => {
    flow.update(depsOf(props))
  })
  const state = useSyncExternalStore(flow.subscribe, flow.getState, flow.getState)
  const view = shareFlowView(state, scheduleId)
  const thing = thingOf(template)

  const box = useRef<HTMLDivElement>(null)
  const shareRef = useRef<HTMLButtonElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const stopRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  // Each step that takes a button away hands the keyboard to the next one.
  const focus = state.focus
  useEffect(() => {
    if (!focus) return
    ;({ share: shareRef, keep: keepRef, stop: stopRef, close: closeRef })[focus.on].current?.focus()
  }, [focus])

  // Escape and a click elsewhere close it, except while a request is out: the flow ignores them
  // then, so an answer (and any failure) lands on a panel that is still open.
  useEffect(() => {
    if (!view.open) return
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) flow.close(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') flow.close(true)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [view.open, flow])

  const { busy, url, error, turnedOff } = view
  return (
    <div ref={box} className="relative">
      <button
        ref={shareRef}
        type="button"
        onClick={() => void flow.start(scheduleId)}
        aria-disabled={busy !== null || undefined}
        aria-expanded={view.open}
        className={`${BTN_PRIMARY} ${WAITING} min-h-10 text-sm`}
      >
        {busy === 'making' ? SHARE.working : SHARE.button}
      </button>
      {view.open && (busy || url || error || turnedOff) && (
        <SharePopover
          inputId={id}
          thing={thing}
          view={view}
          canStop={!!unshare}
          keepRef={keepRef}
          stopRef={stopRef}
          closeRef={closeRef}
          onCopy={() => void flow.copyAgain(scheduleId)}
          onStop={() => flow.stop(scheduleId)}
          onKeep={() => flow.keep()}
          onTurnOff={() => void flow.turnOff(scheduleId)}
          onClose={() => flow.close(true)}
        />
      )}
    </div>
  )
}
