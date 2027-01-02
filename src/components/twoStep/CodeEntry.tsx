'use client'
// Typing the code SchoolMule asked for: on the sign-in page and before every
// change in Settings. Six boxes, or one field for a recovery code.

import { useState, type FormEvent, type ReactNode } from 'react'
import CodeInput from '@/components/start/CodeInput'
import { Button, Field, inputClass } from '@/components/shared/modalKit'
import { CODE_LENGTH, emptyCode } from '@/lib/schoolStart'
import { LOST_PHONE, codeFailure, questionIsOver, questionText } from '@/lib/twoStep'
import type { CodeQuestion } from '@/services/types/twoStep'

interface Props {
  question: CodeQuestion
  submitLabel: string
  /** Throws when the code is refused; what was said is shown here. */
  onCode: (code: string) => Promise<void>
  /** Sends another email. Only for emailed codes. */
  onResend?: (ticket: string) => Promise<unknown>
  /** A new question, once this one is over. */
  onStartAgain: () => void
  startAgainLabel: string
  /** A setup code is from the new app, so a recovery code is no use. */
  recovery?: boolean
  intro?: ReactNode
  /** The sign-in page's heading, by what is asked for. A dialog has its own. */
  heading?: (asking: 'code' | 'recovery' | 'over') => ReactNode
  /** Under the code, above the button ("Remember this device"). */
  children?: ReactNode
}

const linkClass = 'cursor-pointer text-left text-sm font-medium text-cyan-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60'

export default function CodeEntry({ question, submitLabel, onCode, onResend, onStartAgain, startAgainLabel, recovery = true, intro, heading, children }: Props) {
  const [boxes, setBoxes] = useState(emptyCode)
  // A fresh set of boxes, back in the first one, after a wrong or a new code.
  const [round, setRound] = useState(0)
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null)
  const [busy, setBusy] = useState<'checking' | 'sending' | null>(null)
  const [failure, setFailure] = useState<{ text: string; over: boolean } | null>(null)
  const [resent, setResent] = useState(false)

  const clear = () => {
    setBoxes(emptyCode())
    setRound((n) => n + 1)
  }
  const refused = (err: unknown) => {
    setFailure({ text: codeFailure(err), over: questionIsOver(err) })
    if (recoveryCode === null) clear()
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setResent(false)
    const code = recoveryCode === null ? boxes.join('') : recoveryCode.trim()
    if (recoveryCode === null && code.length < CODE_LENGTH) return setFailure({ text: 'Type all 6 digits of the code.', over: false })
    if (!code) return setFailure({ text: 'Type one of your recovery codes.', over: false })
    setFailure(null)
    setBusy('checking')
    try {
      await onCode(code)
    } catch (err) {
      refused(err)
    } finally {
      setBusy(null)
    }
  }

  const resend = async () => {
    if (!onResend) return
    setFailure(null)
    setResent(false)
    setBusy('sending')
    try {
      await onResend(question.ticket)
      setResent(true)
      clear()
    } catch (err) {
      refused(err)
    } finally {
      setBusy(null)
    }
  }

  const switchTo = (next: string | null) => {
    setFailure(null)
    setRecoveryCode(next)
    clear()
  }

  if (failure?.over) {
    return (
      <div className="space-y-4">
        {heading?.('over')}
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{failure.text}</p>
        <Button type="button" onClick={onStartAgain}>{startAgainLabel}</Button>
      </div>
    )
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-5">
      {heading?.(recoveryCode === null ? 'code' : 'recovery')}
      <p id="code-about" className="break-words text-sm leading-relaxed text-slate-600">{recoveryCode === null ? (intro ?? questionText(question)) : 'Type one of the recovery codes you kept when you added the app. Each works once.'}</p>

      {recoveryCode === null ? (
        <CodeInput key={round} boxes={boxes} onChange={setBoxes} disabled={busy !== null} invalid={Boolean(failure)} describedBy="code-about" />
      ) : (
        <Field label="Recovery code" htmlFor="recovery-code">
          <input
            id="recovery-code"
            value={recoveryCode}
            onChange={(e) => setRecoveryCode(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus
            disabled={busy !== null}
            placeholder="ABCD-EFGH-JKMN"
            className={`${inputClass} font-mono tracking-wide`}
          />
        </Field>
      )}

      {failure && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{failure.text}</p>}
      {children}

      <Button type="submit" loading={busy === 'checking'} disabled={busy !== null} className="w-full py-3">{submitLabel}</Button>

      {question.method === 'email' && onResend && (
        <p className="text-sm text-slate-600">
          <span role="status">{resent ? 'We sent a new code. The old one no longer works. ' : ''}</span>
          Nothing yet? Check your junk folder, or{' '}
          <button type="button" onClick={() => void resend()} disabled={busy !== null} className={linkClass}>
            {busy === 'sending' ? 'sending…' : 'send a new code'}
          </button>
          .
        </p>
      )}
      {question.method === 'app' && recovery && (
        <div className="space-y-1">
          <button type="button" onClick={() => switchTo(recoveryCode === null ? '' : null)} disabled={busy !== null} className={linkClass}>
            {recoveryCode === null ? "I don't have my phone: use a recovery code" : 'Use the code from my app'}
          </button>
          {recoveryCode !== null && <p className="text-sm text-slate-500">{LOST_PHONE}</p>}
        </div>
      )}
    </form>
  )
}
