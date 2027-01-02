'use client'
// "Change something": a change in plain words, then a new build with it.

import { useId, useState } from 'react'
import { textareaClass } from '@/components/shared/modalKit'
import { CHANGE_SOMETHING } from '../copy'
import { BTN_PRIMARY } from '../FlowBar'

export default function ChangeSomething({
  mode, busy, working, onSubmit,
}: {
  mode: 'public' | 'app'
  /** Something else is running (a build or a swap check). */
  busy: boolean
  /** This box's own change is being built. */
  working: boolean
  onSubmit: (instruction: string) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const send = () => {
    if (busy) return
    const text = draft.trim()
    if (!text) return setError(CHANGE_SOMETHING.empty)
    setError(null)
    onSubmit(text)
  }

  return (
    <section className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-[18px] print:hidden">
      <label htmlFor={id} className="font-display text-lg font-semibold">{CHANGE_SOMETHING.label}</label>
      <textarea
        id={id}
        rows={3}
        value={draft}
        placeholder={CHANGE_SOMETHING.placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send()
        }}
        className={`${textareaClass} text-[15px] leading-normal`}
      />
      <button type="button" onClick={send} disabled={busy} className={BTN_PRIMARY}>
        {working ? CHANGE_SOMETHING.working : CHANGE_SOMETHING.submit}
      </button>
      <div aria-live="polite">{error && <p role="alert" className="text-sm text-rose-700">{error}</p>}</div>
      {mode === 'public' && <p className="text-[13px] leading-normal text-slate-600">{CHANGE_SOMETHING.note}</p>}
    </section>
  )
}
