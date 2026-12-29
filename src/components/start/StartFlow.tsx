'use client'

// /start: someone makes their own school. Account (Google, or a 6-digit code
// to their email), then the school's details, then straight in as its first
// admin. Nobody is signed in until the school exists; until then the server's
// ticket carries the proof of their email from step to step. What they typed,
// and the step they are on, is kept for this tab, so a refresh loses nothing.

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { trackEvent } from '@/components/marketing/film/filmEvents'
import { SignupFrame } from '@/components/signup/SignupShell'
import {
  backToAccount, blankProgress, clearProgress, codeSent, emailProven, loadProgress, saveProgress, startErrorText,
  type SchoolDraft, type StartProgress,
} from '@/lib/schoolStart'
import { isApiError } from '@/services/apiClient'
import { createSchool, getSignupStatus, uploadNewSchoolLogo } from '@/services/schoolSignupService'
import { startSession } from '@/services/sessionSync'
import type { CodeSent, SignupProof } from '@/services/types/schoolSignup'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import AccountStep from './AccountStep'
import ClosedNotice from './ClosedNotice'
import CodeStep from './CodeStep'
import SchoolStep, { type NewSchool } from './SchoolStep'
import SignedInNotice from './SignedInNotice'
import StartStepper from './StartStepper'

/** How long the page waits to hear whether sign-up is open before showing the form anyway: the server refuses if it isn't. */
const STATUS_WAIT_MS = 3000
/** How long a logo may keep a founder out of their new school. */
const LOGO_WAIT_MS = 20_000

/** The logo's address once saved, or null when it wasn't (or took too long). */
const saveLogo = (file: File, token: string): Promise<string | null> =>
  Promise.race([
    uploadNewSchoolLogo(file, token).then((saved) => saved.logoUrl, () => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), LOGO_WAIT_MS)),
  ])

function useSignupsOpen() {
  // Null until the server has said.
  const [open, setOpen] = useState<boolean | null>(null)
  useEffect(() => {
    let current = true
    const assumeOpen = () => { if (current) setOpen((known) => known ?? true) }
    const timer = setTimeout(assumeOpen, STATUS_WAIT_MS)
    getSignupStatus().then((status) => { if (current) setOpen(status.open) }, assumeOpen)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [])
  return [open, setOpen] as const
}

export default function StartFlow() {
  const router = useRouter()
  const user = useUserStore((s) => s.user)
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [open, setOpen] = useSignupsOpen()
  const [progress, setProgress] = useState<StartProgress>(() => loadProgress() ?? blankProgress())
  const [returning, setReturning] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  // From the press of "Create my school" until the page is left: the session
  // that starts on the way is the founder's own, not "already signed in".
  const [creating, setCreating] = useState(false)

  useEffect(() => { saveProgress(progress) }, [progress])

  const toAccount = useCallback((why: string | null) => {
    setNotice(why)
    setReturning(true)
    setProgress(backToAccount)
  }, [])

  // The refusals that change the page rather than a field on it.
  const onRefused = useCallback((err: unknown): boolean => {
    if (!isApiError(err)) return false
    if (err.code === 'SIGNUPS_CLOSED') {
      setOpen(false)
      return true
    }
    if (err.code === 'TICKET_EXPIRED') {
      toAccount(startErrorText(err.code, err.message))
      return true
    }
    return false
  }, [setOpen, toAccount])

  const onCodeSent = (sent: CodeSent) => {
    setNotice(null)
    setProgress((p) => codeSent(p, sent, Date.now()))
  }

  const onProven = (proof: SignupProof) => {
    trackEvent('start_email_proven')
    setNotice(null)
    setProgress((p) => emailProven(p, proof))
  }

  const changeSchool = (patch: Partial<SchoolDraft>) => setProgress((p) => ({ ...p, school: { ...p.school, ...patch } }))

  const create = async (school: NewSchool, logo: File | null) => {
    setCreating(true)
    let session
    try {
      session = await createSchool({ ticket: progress.ticket ?? '', ...school, acceptTerms: true })
    } catch (err) {
      setCreating(false)
      throw err
    }
    // The school exists from here on: a logo that won't save is only a note.
    const schoolLogoUrl = logo ? await saveLogo(logo, session.token) : null
    if (logo && !schoolLogoUrl) {
      showNotification("Your school is ready, but its logo didn't save. You can add it again from Get started.", 'info', 8000)
    }
    startSession(schoolLogoUrl ? { ...session, schoolLogoUrl } : session)
    clearProgress()
    trackEvent('start_school_created')
    router.replace('/get-started')
  }

  if (user.id && !creating) {
    return (
      <SignupFrame variant="start" signInLine={false}>
        <SignedInNotice user={user} />
      </SignupFrame>
    )
  }

  if (open === false) {
    return (
      <SignupFrame variant="start" signInLine={false}>
        <ClosedNotice />
      </SignupFrame>
    )
  }

  const { step, fullName, email, signupId, resendAt, ticket, school } = progress
  return (
    <SignupFrame variant="start" signInLine={false}>
      <div className="space-y-6">
        <StartStepper step={step} />
        {open === null ? (
          <p role="status" className="min-h-96 text-sm text-slate-500">Loading…</p>
        ) : step === 'school' && ticket ? (
          <SchoolStep
            email={email}
            ticket={ticket}
            draft={school}
            onChange={changeSchool}
            creating={creating}
            onCreate={create}
            onDifferentEmail={() => toAccount(null)}
            onRefused={onRefused}
          />
        ) : step === 'code' && signupId ? (
          <CodeStep
            fullName={fullName}
            email={email}
            signupId={signupId}
            resendAt={resendAt}
            onCodeSent={onCodeSent}
            onProven={onProven}
            onDifferentEmail={() => toAccount(null)}
            onRefused={onRefused}
          />
        ) : (
          <AccountStep
            fullName={fullName}
            email={email}
            onChange={(patch) => setProgress((p) => ({ ...p, ...patch }))}
            returning={returning}
            notice={notice}
            onCodeSent={onCodeSent}
            onProven={onProven}
            onRefused={onRefused}
          />
        )}
      </div>
    </SignupFrame>
  )
}
