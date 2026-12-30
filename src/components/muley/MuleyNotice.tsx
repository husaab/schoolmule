'use client'
// The AI notice, shown in the panel in place of the conversation until the
// person presses Continue (lib/muley/notice). Not now closes the panel; the
// notice is there again next time. The server takes no question before
// Continue, so this is the only way in.

import { useState } from 'react'
import MuleyAvatar from './MuleyAvatar'
import type { MuleyTone } from './tone'
import type { MuleyNotice as Notice } from '@/lib/muley/notice'

type Props = {
  notice: Notice
  problem: string | null
  /** The school's AI is off: a plain notice. */
  paused: boolean
  tone: MuleyTone
  onContinue: () => Promise<void>
  onNotNow: () => void
}

export default function MuleyNotice({ notice, problem, paused, tone, onContinue, onNotNow }: Props) {
  const [busy, setBusy] = useState(false)
  const accept = async () => {
    setBusy(true)
    try {
      await onContinue()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section data-tour="muley.notice" aria-labelledby="muley-notice-title" className="flex flex-col items-center pt-4 text-center">
      <MuleyAvatar size={72} framed={false} />
      <h3 id="muley-notice-title" className="mt-3 font-display text-lg font-semibold text-slate-900">{notice.title}</h3>
      <p className="mt-2 text-left text-sm leading-relaxed text-slate-700">{notice.intro}</p>
      <ul className={`mt-3 list-disc space-y-1.5 pl-5 text-left text-sm leading-relaxed text-slate-600 ${tone.bullet}`}>
        {notice.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <a href={notice.privacyHref} target="_blank" rel="noreferrer" className={`mt-3 self-start text-sm font-medium underline underline-offset-2 ${tone.headerText}`}>
        Privacy policy
      </a>
      {problem && (
        <p
          role="alert"
          className={`mt-4 w-full rounded-xl border px-3 py-2 text-left text-sm ${paused ? 'border-line bg-fill text-slate-700' : 'border-amber-200 bg-amber-50 text-amber-900'}`}
        >
          {problem}
        </p>
      )}
      <div className="mt-5 flex w-full items-center justify-end gap-2">
        <button type="button" onClick={onNotNow} className="cursor-pointer rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900">
          Not now
        </button>
        <button
          type="button"
          data-tour="muley.notice.continue"
          onClick={() => void accept()}
          disabled={busy}
          className={`cursor-pointer rounded-xl px-5 py-2 text-sm font-semibold text-white shadow-sm disabled:cursor-wait disabled:opacity-60 ${tone.send}`}
        >
          {busy ? 'One moment…' : 'Continue'}
        </button>
      </div>
    </section>
  )
}
