'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { trackEvent } from '@/components/marketing/film/filmEvents'
import { CODE_LENGTH, emptyCode, startPasswordError } from '@/lib/schoolStart'
import { requestCode, verifyCode } from '@/services/schoolSignupService'
import type { CodeSent, SignupProof } from '@/services/types/schoolSignup'
import CodeInput from './CodeInput'
import { type Failure, FailureNote, failureOf, linkClass, StepHeading, SubmitButton } from './parts'
import StartPassword, { focusPassword } from './StartPassword'

interface Props {
  fullName: string
  email: string
  signupId: string
  /** When another code may be sent (ms). */
  resendAt: number | null
  /** Chosen here, and sent with the school. */
  password: string
  onPassword: (password: string) => void
  onCodeSent: (sent: CodeSent) => void
  onProven: (proof: SignupProof) => void
  onDifferentEmail: () => void
  /** True when the flow has dealt with a refusal itself. */
  onRefused: (err: unknown) => boolean
}

/**
 * "send a new code", once another may be sent. Give it `resendAt` as its key:
 * the clock stops when a wait is over, so each new wait starts a fresh one.
 */
function SendAgain({ resendAt, sending, disabled, onSend }: { resendAt: number | null; sending: boolean; disabled: boolean; onSend: () => void }) {
  const [now, setNow] = useState(() => Date.now())
  const wait = resendAt === null ? 0 : Math.max(0, Math.ceil((resendAt - now) / 1000))
  const waiting = wait > 0
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [waiting])

  if (waiting) return <>send a new code in {wait} {wait === 1 ? 'second' : 'seconds'}.</>
  return (
    <>
      <button type="button" onClick={onSend} disabled={disabled} className={`${linkClass} cursor-pointer disabled:opacity-60`}>
        {sending ? 'sending a new code…' : 'send a new code'}
      </button>
      .
    </>
  )
}

/** Step 1b: type the code from the email, and choose a password. */
export default function CodeStep({ fullName, email, signupId, resendAt, password, onPassword, onCodeSent, onProven, onDifferentEmail, onRefused }: Props) {
  const [boxes, setBoxes] = useState(emptyCode)
  // A fresh set of boxes, back in the first one, after a wrong or a new code.
  const [round, setRound] = useState(0)
  const [busy, setBusy] = useState<'checking' | 'sending' | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [resent, setResent] = useState(false)
  const [tried, setTried] = useState(false)
  const wrongPassword = startPasswordError(password, true)

  const startAgain = () => {
    setBoxes(emptyCode())
    setRound((n) => n + 1)
  }

  const check = async (e: FormEvent) => {
    e.preventDefault()
    setResent(false)
    setTried(true)
    const code = boxes.join('')
    if (code.length < CODE_LENGTH) return setFailure({ code: null, text: 'Type all 6 digits of the code.' })
    setFailure(null)
    // Before the code is used up: once it is, this step is over.
    if (wrongPassword) return focusPassword()
    setBusy('checking')
    try {
      onProven(await verifyCode({ signupId, code }))
    } catch (err) {
      if (onRefused(err)) return
      const next = failureOf(err)
      setFailure(next)
      if (next.code === 'CODE_WRONG' || next.code === 'CODE_EXPIRED') startAgain()
    } finally {
      setBusy(null)
    }
  }

  const sendAgain = async () => {
    setFailure(null)
    setResent(false)
    setBusy('sending')
    try {
      const sent = await requestCode({ fullName, email, website: '' })
      trackEvent('start_code_sent')
      onCodeSent(sent)
      setResent(true)
      startAgain()
    } catch (err) {
      if (!onRefused(err)) setFailure(failureOf(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <form onSubmit={check} noValidate className="space-y-6">
      <button
        type="button"
        onClick={onDifferentEmail}
        className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700"
      >
        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
        Use a different email
      </button>

      <StepHeading title="Check your email">
        <span id="code-sent">
          We sent a 6-digit code to <strong className="break-words font-semibold text-slate-900">{email}</strong>. It works for 10 minutes.
        </span>
      </StepHeading>

      <CodeInput
        key={round}
        boxes={boxes}
        onChange={setBoxes}
        disabled={busy !== null}
        invalid={failure?.code === 'CODE_WRONG'}
        describedBy="code-sent"
      />

      <FailureNote failure={failure} />
      <StartPassword label="Choose a password" email={email} value={password} onChange={onPassword} error={tried ? wrongPassword : null} />
      <SubmitButton busy={busy === 'checking'} busyLabel="Checking…" disabled={busy !== null}>Continue</SubmitButton>

      <p className="text-sm text-slate-600">
        <span role="status">{resent ? 'We sent a new code. ' : ''}</span>
        Nothing yet? Check your junk folder, or{' '}
        <SendAgain key={resendAt} resendAt={resendAt} sending={busy === 'sending'} disabled={busy !== null} onSend={() => void sendAgain()} />
      </p>
    </form>
  )
}
