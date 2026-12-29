'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { GoogleMark } from '@/components/auth/GoogleSignIn'
import { trackEvent } from '@/components/marketing/film/filmEvents'
import { useGoogleSignIn } from '@/hooks/useGoogleSignIn'
import { accountProblems } from '@/lib/schoolStart'
import { continueWithGoogle, requestCode } from '@/services/schoolSignupService'
import type { CodeSent, SignupProof } from '@/services/types/schoolSignup'
import {
  type Failure, FailureNote, failureOf, fieldClass, FieldError, labelClass, linkClass, quietClass, Spinner, StepHeading, SubmitButton, TermsLinks,
} from './parts'

interface Props {
  fullName: string
  email: string
  onChange: (patch: { fullName?: string; email?: string }) => void
  /** They came back from a later step: a different email, or a proof that ran out (`notice` says so). */
  returning: boolean
  notice: string | null
  onCodeSent: (sent: CodeSent) => void
  onProven: (proof: SignupProof) => void
  /** True when the flow has dealt with a refusal itself. */
  onRefused: (err: unknown) => boolean
}

/** Step 1: prove an email, with Google or with a code sent to it. */
export default function AccountStep({ fullName, email, onChange, returning, notice, onCodeSent, onProven, onRefused }: Props) {
  const google = useGoogleSignIn()
  const [website, setWebsite] = useState('')
  const [busy, setBusy] = useState<'google' | 'email' | null>(null)
  const [tried, setTried] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const problems = tried ? accountProblems({ fullName, email }) : {}

  const refused = (err: unknown) => {
    if (!onRefused(err)) setFailure(failureOf(err))
  }

  const withGoogle = async () => {
    setFailure(null)
    // requestCode opens the popup straight from this click.
    let code: string | null
    try {
      code = await google.requestCode()
    } catch (err) {
      return setFailure({ code: null, text: (err as Error).message })
    }
    if (!code) return
    setBusy('google')
    try {
      onProven(await continueWithGoogle({ code }))
    } catch (err) {
      refused(err)
    } finally {
      setBusy(null)
    }
  }

  const withEmail = async (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    setFailure(null)
    const wrong = accountProblems({ fullName, email })
    if (wrong.fullName || wrong.email) {
      document.getElementById(wrong.fullName ? 'start-name' : 'start-email')?.focus()
      return
    }
    const person = { fullName: fullName.trim(), email: email.trim() }
    setBusy('email')
    try {
      const sent = await requestCode({ ...person, website })
      trackEvent('start_code_sent')
      onChange(person)
      onCodeSent(sent)
    } catch (err) {
      refused(err)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6">
      <StepHeading title="Create your account">You’ll be the first admin of your school. You can add others later.</StepHeading>

      {notice && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{notice}</p>
      )}

      {/* Not set up, or blocked: the email below stands on its own. */}
      {google.enabled && !google.failed && (
        <>
          <button type="button" onClick={() => void withGoogle()} disabled={busy !== null} className={quietClass}>
            {busy === 'google' ? <Spinner /> : <GoogleMark />}
            Continue with Google
          </button>
          <div className="flex items-center gap-3" role="separator" aria-label="or use your email">
            <span className="h-px flex-1 bg-slate-300" />
            <span className="text-sm text-slate-500" aria-hidden="true">or use your email</span>
            <span className="h-px flex-1 bg-slate-300" />
          </div>
        </>
      )}

      <form onSubmit={withEmail} noValidate className="space-y-6">
        <div>
          <label htmlFor="start-name" className={labelClass}>Your name</label>
          <input
            id="start-name"
            type="text"
            autoComplete="name"
            required
            value={fullName}
            onChange={(e) => onChange({ fullName: e.target.value })}
            aria-invalid={Boolean(problems.fullName) || undefined}
            aria-describedby={problems.fullName ? 'start-name-error' : undefined}
            className={fieldClass(Boolean(problems.fullName))}
          />
          <FieldError id="start-name-error">{problems.fullName}</FieldError>
        </div>
        <div>
          <label htmlFor="start-email" className={labelClass}>Work email</label>
          <input
            id="start-email"
            type="email"
            autoComplete="email"
            autoFocus={returning}
            required
            value={email}
            onChange={(e) => onChange({ email: e.target.value })}
            aria-invalid={Boolean(problems.email) || undefined}
            aria-describedby={problems.email ? 'start-email-error start-email-hint' : 'start-email-hint'}
            className={fieldClass(Boolean(problems.email))}
          />
          <FieldError id="start-email-error">{problems.email}</FieldError>
          <p id="start-email-hint" className="mt-2 text-sm text-slate-600">We’ll email you a 6-digit code. No password needed yet.</p>
        </div>

        {/* Honeypot: hidden from people, bots fill it in. */}
        <input
          type="text"
          name="website"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
        />

        <FailureNote failure={failure} />
        <SubmitButton busy={busy === 'email'} busyLabel="Sending your code…" disabled={busy !== null}>Email me a code</SubmitButton>
      </form>

      <div className="space-y-6 text-center text-sm text-slate-600">
        <p>By continuing you agree to the <TermsLinks />.</p>
        <p>Does your school already use SchoolMule? <Link href="/signup" className={linkClass}>Find your school</Link></p>
      </div>
    </div>
  )
}
