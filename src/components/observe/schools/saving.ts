// src/components/observe/schools/saving.ts
// The owner's changes to what a school pays, made in a dialog. It can't be left
// while one is made, or a refusal would never be read; and an answer that comes
// once another dialog is open closes nothing.
'use client'

import { useEffect, useRef, useState } from 'react'
import { useNotificationStore } from '@/store/useNotificationStore'

interface Change {
  busy: (is: boolean) => void
  done: () => void
  /** What is behind the dialog is read again: also after a refusal, for it may be something else by now. */
  changed: () => void
  close: () => void
  refused: (err: unknown) => void
  /** Refused, with nowhere left to say it. */
  missed: (err: unknown) => void
  /** Is the dialog it was pressed in still the one that is open? */
  here: () => boolean
}

export async function makeChange(call: () => Promise<unknown>, { busy, done, changed, close, refused, missed, here }: Change): Promise<void> {
  busy(true)
  try {
    await call()
  } catch (err) {
    busy(false)
    if (here()) refused(err)
    else missed(err)
    return changed()
  }
  busy(false)
  done()
  changed()
  if (here()) close()
}

export const wordsOf = (err: unknown): string => (err instanceof Error && err.message ? err.message : "It couldn't be saved. Try again.")

export interface SavingProps {
  onClose: () => void
  onChanged: () => void
  /** The dialog can't be closed while this is so. */
  onBusy: (busy: boolean) => void
}

/** `problem`: why the last change was refused, to be said in the dialog. `say`: a refusal in other words. */
export function useSaving({ onClose, onChanged, onBusy }: SavingProps, say: (err: unknown) => string = wordsOf) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => { here.current = false }
  }, [])

  const run = (call: () => Promise<unknown>, done: string) => {
    setProblem(null)
    return makeChange(call, {
      busy: (is) => { setSaving(is); onBusy(is) },
      done: () => notify(done, 'success'),
      changed: onChanged,
      close: onClose,
      refused: (err) => setProblem(say(err)),
      missed: (err) => notify(say(err), 'error'),
      here: () => here.current,
    })
  }
  return { saving, problem, run }
}
