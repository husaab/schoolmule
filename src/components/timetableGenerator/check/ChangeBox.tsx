'use client'
// "Change anything": a change in plain words. The reply's patch is applied, the cards it touched light
// up for a moment, a line says what changed, and Undo puts the setup back as it was before. A reply is
// only applied to the setup it was asked about: after an edit in the meantime it offers to send again.

import { useEffect, useId, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { cardsTouched, type CardId } from '@/lib/timetable/edits'
import type { TimetableSetup } from '@/lib/timetable/types'
import { textareaClass } from '@/components/shared/modalKit'
import { useTimetableGeneratorStore } from '@/store/useTimetableGeneratorStore'
import { CHANGE, ERRORS } from '../copy'
import type { GeneratorService } from '../service'

export default function ChangeBox({
  service, onChanged, autoFocus = false,
}: {
  service: GeneratorService
  onChanged: (cards: CardId[]) => void
  /** Put the cursor here when it opens ("Say it differently" on Nothing fits). */
  autoFocus?: boolean
}) {
  const id = useId()
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (!autoFocus) return
    box.current?.scrollIntoView({ block: 'center' })
    box.current?.focus({ preventScroll: true })
  }, [autoFocus])
  const setup = useTimetableGeneratorStore((s) => s.setup)
  const applyPatch = useTimetableGeneratorStore((s) => s.applyPatch)
  const undo = useTimetableGeneratorStore((s) => s.undo)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  // Inside SchoolMule, a read-only school's AI is off: said as a plain notice, and sending again won't help.
  const [paused, setPaused] = useState(false)
  const [last, setLast] = useState<{ summary: string; after: TimetableSetup | null; undone: boolean } | null>(null)
  const [moved, setMoved] = useState(false)
  const sending = useRef(false)

  const canUndo = !!last && !last.undone && last.after === setup

  const send = async () => {
    // Cmd/Ctrl+Enter can fire again before the button shows it is busy, or once it is off.
    if (sending.current || paused) return
    const instruction = draft.trim()
    if (!instruction || !setup) return setMessage(CHANGE.empty)
    const sent = setup
    sending.current = true
    setBusy(true)
    setMessage(null)
    setMoved(false)
    const out = await service.revise(sent, instruction)
    sending.current = false
    setBusy(false)
    if (!out.ok) {
      setPaused(out.paused === true)
      return setMessage(out.message)
    }
    // The reply's patch was written for the setup sent. Applied to another it could change the wrong things.
    if (useTimetableGeneratorStore.getState().setup !== sent) return setMoved(true)
    if (!applyPatch(out.value.patch)) return setMessage(useTimetableGeneratorStore.getState().error ?? ERRORS.generic)
    setLast({ summary: out.value.summary, after: useTimetableGeneratorStore.getState().setup, undone: false })
    setDraft('')
    onChanged(cardsTouched(out.value.patch))
  }

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-5">
      <label htmlFor={id} className="font-display text-lg font-semibold text-slate-900">{CHANGE.label}</label>
      <p className="text-sm leading-normal text-slate-600">{CHANGE.hint}</p>
      <textarea
        ref={box}
        id={id}
        rows={3}
        value={draft}
        placeholder={CHANGE.placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void send()
        }}
        className={`${textareaClass} text-[15px] leading-normal`}
      />
      <button
        type="button"
        onClick={() => void send()}
        disabled={busy || paused}
        className={`inline-flex min-h-11 cursor-pointer items-center self-start rounded-[10px] border border-accent bg-white px-4.5 text-[15px] font-medium text-accent transition-colors hover:bg-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 ${paused ? 'disabled:cursor-not-allowed' : 'disabled:cursor-wait'}`}
      >
        {busy ? CHANGE.working : CHANGE.submit}
      </button>
      <div aria-live="polite" className="flex flex-col gap-2">
        {message && <p role="alert" className={`text-sm ${paused ? 'rounded-[10px] bg-fill px-3 py-2.5 text-slate-700' : 'text-rose-700'}`}>{message}</p>}
        {moved && (
          <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] bg-amber-50 px-3 py-2.5 text-sm leading-snug text-amber-900">
            <span className="flex-auto">{CHANGE.moved}</span>
            <button
              type="button"
              onClick={() => void send()}
              disabled={busy}
              className="flex-none cursor-pointer font-medium text-accent underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait"
            >
              {CHANGE.sendAgain}
            </button>
          </div>
        )}
        {last && !last.undone && (
          <div className="flex gap-2.5 rounded-[10px] bg-cyan-50 px-3 py-2.5 text-sm leading-snug text-cyan-800">
            <Check className="mt-px size-[18px] flex-none" strokeWidth={2} aria-hidden />
            <span className="flex-auto">{last.summary}</span>
            {canUndo && (
              <button
                type="button"
                onClick={() => {
                  undo()
                  setLast({ ...last, undone: true })
                }}
                className="flex-none cursor-pointer font-medium text-accent underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {CHANGE.undo}
              </button>
            )}
          </div>
        )}
        {last?.undone && <p className="text-sm text-slate-600">{CHANGE.undone}</p>}
      </div>
    </section>
  )
}
