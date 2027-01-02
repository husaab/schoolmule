'use client'

// /start: someone makes their own school. Account (Google, or a 6-digit code
// to their email), then the school's details, then straight in as its first
// admin. Nobody is signed in until the school exists; until then the server's
// ticket carries the proof of their email from step to step. What they typed,
// and the step they are on, is kept for this tab, so a refresh loses nothing but
// the password and a picked logo.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { trackEvent } from '@/components/marketing/film/filmEvents'
import type { LogoChoice } from '@/components/branding/LogoPicker'
import { SignupFrame } from '@/components/signup/SignupShell'
import { GET_STARTED_PATH } from '@/lib/authRouting'
import { cameFrom, rememberFrom } from '@/lib/marketing/cameFrom'
import {
  backToAccount, blankProgress, choseAPassword, clearProgress, codeSent, emailProven, loadProgress, LOGO_AGAIN, saveProgress, startErrorText,
  type ProvenBy, type SchoolDraft, type StartProgress,
} from '@/lib/schoolStart'
import { LOGIN_NOTICE_PARAM, LOGIN_NOTICE_SCHOOL_READY, LOGIN_NOTICE_SCHOOL_READY_PASSWORD } from '@/lib/loginNotice'
import { isApiError } from '@/services/apiClient'
import { getToken } from '@/services/authService'
import { uploadSchoolLogo } from '@/services/schoolSetupService'
import { createSchool, getSignupStatus } from '@/services/schoolSignupService'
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
/** How long it waits to hear who a stored sign-in belongs to: past it, the server can't be reached and the form is the best there is. */
const SESSION_WAIT_MS = 8000
/** How long a logo may keep a founder out of their new school. */
const LOGO_WAIT_MS = 20_000

/** Saves the logo and shows it in the menu. False when it wasn't saved, or took too long. */
async function saveLogo(file: File): Promise<boolean> {
  const logoUrl = await Promise.race([
    uploadSchoolLogo(file).then((saved) => saved.logoUrl, () => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), LOGO_WAIT_MS)),
  ])
  if (!logoUrl) return false
  const { user, setUser } = useUserStore.getState()
  if (user.id) setUser({ ...user, schoolLogoUrl: logoUrl })
  return true
}

/** True once `ms` have gone by. */
function useElapsed(ms: number): boolean {
  const [elapsed, setElapsed] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setElapsed(true), ms)
    return () => clearTimeout(timer)
  }, [ms])
  return elapsed
}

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
  // In memory and nowhere else: a refresh loses it, and the school step asks for it again.
  const [password, setPassword] = useState('')
  // Kept here, not on the school step, so confirming the email again doesn't lose it. A refresh does.
  const [logo, setLogo] = useState<LogoChoice>({ kind: 'keep' })
  const logoLost = progress.logoPicked && logo.kind !== 'new'
  // From the press of "Create my school" until the page is left: the session
  // that starts on the way is the founder's own, not "already signed in".
  const [creating, setCreating] = useState(false)
  // On the way to /login: the school is already there, so nothing here is worth keeping.
  const [leaving, setLeaving] = useState(false)
  // Signed in, but AuthGuard is still asking the server who that is.
  const askedLongEnough = useElapsed(SESSION_WAIT_MS)
  const checkingSession = !user.id && !creating && !askedLongEnough && Boolean(getToken())

  useEffect(() => { if (!leaving) saveProgress(progress) }, [progress, leaving])
  useEffect(() => rememberFrom(window.location.search), [])

  // Read when a refusal comes, so that onRefused stays the same one while they type.
  const hasPassword = useRef(false)
  useEffect(() => { hasPassword.current = choseAPassword(progress, password) }, [progress, password])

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
    // Their school was made, but the answer that signs them in never got here. They know the way in, or the welcome email has it.
    if (err.code === 'SCHOOL_READY_SIGN_IN') {
      setLeaving(true)
      clearProgress()
      trackEvent('start_school_created')
      router.replace(`/login?${LOGIN_NOTICE_PARAM}=${hasPassword.current ? LOGIN_NOTICE_SCHOOL_READY_PASSWORD : LOGIN_NOTICE_SCHOOL_READY}`)
      return true
    }
    return false
  }, [setOpen, toAccount, router])

  const onCodeSent = (sent: CodeSent) => {
    setNotice(null)
    setProgress((p) => codeSent(p, sent, Date.now()))
  }

  const onProven = (proof: SignupProof, by: ProvenBy) => {
    trackEvent('start_email_proven')
    setNotice(null)
    setProgress((p) => emailProven(p, proof, by))
  }

  const changeSchool = (patch: Partial<SchoolDraft>) => setProgress((p) => ({ ...p, school: { ...p.school, ...patch } }))

  const pickLogo = (choice: LogoChoice) => {
    setLogo(choice)
    setProgress((p) => ({ ...p, logoPicked: choice.kind === 'new' }))
  }

  const create = async (school: NewSchool) => {
    setCreating(true)
    let session
    const from = cameFrom()
    try {
      session = await createSchool({ ticket: progress.ticket ?? '', ...school, acceptTerms: true, ...(from && { cameFrom: from }) })
    } catch (err) {
      setCreating(false)
      throw err
    }
    // The school exists: sign its founder in before anything else can go wrong.
    startSession(session)
    // Done with. The page stays up while a logo is saved.
    setPassword('')
    clearProgress()
    trackEvent('start_school_created')
    // A logo that won't save is only a note.
    if (logo.kind === 'new' && !(await saveLogo(logo.file))) {
      showNotification("Your school is ready, but its logo didn't save. You can add it again from Get started.", 'info', 8000)
    }
    router.replace(GET_STARTED_PATH)
  }

  if (user.id && !creating) {
    return (
      <SignupFrame variant="startNotice" signInLine={false}>
        <SignedInNotice user={user} />
      </SignupFrame>
    )
  }

  if (open === false) {
    return (
      <SignupFrame variant="startNotice" signInLine={false}>
        <ClosedNotice />
      </SignupFrame>
    )
  }

  const { step, fullName, email, signupId, resendAt, ticket, provenBy, school } = progress
  return (
    <SignupFrame variant="start" signInLine={false}>
      <div className="space-y-6">
        <StartStepper step={step} />
        {open === null || checkingSession || leaving ? (
          <p role="status" className="min-h-96 text-sm text-slate-500">Loading…</p>
        ) : step === 'school' && ticket ? (
          <SchoolStep
            email={email}
            ticket={ticket}
            draft={school}
            onChange={changeSchool}
            logo={logo}
            logoLost={logoLost}
            onLogo={pickLogo}
            needsPassword={provenBy === 'code'}
            password={password}
            onPassword={setPassword}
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
            password={password}
            onPassword={setPassword}
            onCodeSent={onCodeSent}
            onProven={(proof) => onProven(proof, 'code')}
            onDifferentEmail={() => toAccount(null)}
            onRefused={onRefused}
          />
        ) : (
          <AccountStep
            fullName={fullName}
            email={email}
            onChange={(patch) => setProgress((p) => ({ ...p, ...patch }))}
            returning={returning}
            notice={notice && logoLost ? `${notice} ${LOGO_AGAIN}` : notice}
            onCodeSent={onCodeSent}
            onProven={(proof) => onProven(proof, 'google')}
            onRefused={onRefused}
          />
        )}
      </div>
    </SignupFrame>
  )
}
