'use client'
// Save (free page, first build only): where the timetable is kept. School name, your name, role, work
// email and an unticked box for tips; then a 6-digit code from the email, no password. The code
// email is transactional, so the box is only for tips and news. The token lands in
// sm.timetable.token (timetableService.verify); then the page saves the setup and builds.
//
// purpose="signIn" is the same code, for someone whose workspace exists (a dead or rotated token, a
// second device): only the email, and only the email and code are sent. Nothing is built.

import { useId, useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import HeaderBack from '@/components/shell/HeaderBack'
import { inputClass, selectClass } from '@/components/shared/modalKit'
import { ApiError } from '@/services/apiClient'
import * as tt from '@/services/timetableService'
import type { TimetableSetup } from '@/lib/timetable/types'
import { ERRORS, SAVE, SIGN_IN, TEMPLATE_COPY, thingOf, type TemplateCopy } from './copy'
import { BTN_LINK, BTN_PRIMARY } from './FlowBar'
import { BODY_FONT } from './check/ui'

export interface SaveStepProps {
  /** 'save' (the default) makes the workspace; 'signIn' gets back into one. */
  purpose?: 'save' | 'signIn'
  /** Needed to save; signing in can go without. */
  setup?: TimetableSetup | null
  copy?: TemplateCopy
  /** The code checked out and the token is stored: save the setup and build, or open the timetables. */
  onSaved: (workspace: unknown) => void | Promise<void>
  onBack: () => void
  /** The build that follows is running. */
  building?: boolean
  /** Said above the form, such as "Your session ended". */
  note?: string | null
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const FIELD = `${inputClass} min-h-[46px] text-[15px]`
const LABEL = 'mb-1.5 block text-sm font-medium text-slate-800'

/** A backend refusal in its own words when it has some, else ours. */
function refusal(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status < 500) {
    const own = err.message.trim()
    return own && own !== 'Something went wrong' ? own : fallback
  }
  return ERRORS.generic
}

export default function SaveStep({ purpose = 'save', setup = null, copy, onSaved, onBack, building = false, note }: SaveStepProps) {
  const ids = { school: useId(), name: useId(), role: useId(), email: useId(), code: useId(), consent: useId() }
  const signIn = purpose === 'signIn' || !setup
  const template = setup?.template ?? 'school'
  const words = copy ?? TEMPLATE_COPY[template]
  const school = template === 'school'
  const roles = school ? SAVE.schoolRoles : SAVE.otherRoles
  const thing = thingOf(template)

  const [stage, setStage] = useState<'form' | 'code'>('form')
  const [schoolName, setSchoolName] = useState('')
  const [personName, setPersonName] = useState('')
  const [role, setRole] = useState(roles[0])
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const nameLabel = school ? SAVE.schoolName : SAVE.orgName

  const sendCode = async (again = false) => {
    setError(null)
    setInfo(null)
    if (!signIn && !schoolName.trim()) return setError(SAVE.missing(nameLabel))
    if (!signIn && !personName.trim()) return setError(SAVE.missing(SAVE.yourName.replace(/^Your /, '')))
    if (!EMAIL.test(email.trim())) return setError(SAVE.badEmail)
    setBusy(true)
    try {
      const out = await tt.requestCode(email.trim())
      if (tt.isRateLimited(out)) return setError(out.message)
      setStage('code')
      if (again) setInfo(SAVE.resent)
    } catch (err) {
      setError(refusal(err, SAVE.badEmail))
    } finally {
      setBusy(false)
    }
  }

  const checkCode = async () => {
    setError(null)
    setInfo(null)
    if (code.length !== 6) return setError(SAVE.badCode)
    setBusy(true)
    try {
      const out = await tt.verify(
        signIn || !setup
          ? { email: email.trim(), code }
          : {
              email: email.trim(),
              code,
              schoolName: schoolName.trim(),
              personName: personName.trim(),
              role,
              marketingConsent: consent,
              template,
              setup,
            },
      )
      if (tt.isRateLimited(out) || tt.isWorkspaceExpired(out)) return setError(out.message)
      setBusy(false)
      await onSaved(out.workspace)
    } catch (err) {
      setError(refusal(err, SAVE.wrongCode))
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (stage === 'form') void sendCode()
    else void checkCode()
  }

  const working = busy || building

  return (
    <div className={`${BODY_FONT} flex flex-col gap-6 text-slate-900`}>
      <HeaderBack inBody onClick={onBack}>{signIn ? SIGN_IN.back : SAVE.back(words.noun)}</HeaderBack>
      <div className="flex flex-wrap items-start gap-10">
        <section className="flex min-w-0 flex-[1_1_360px] flex-col gap-4 pt-2">
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{signIn ? SIGN_IN.title : SAVE.title(thing)}</h1>
          <p className="text-base leading-relaxed text-slate-600">{signIn ? SIGN_IN.lead : SAVE.lead}</p>
          {!signIn && (
            <ul className="mt-1.5 flex flex-col gap-3">
              {SAVE.perks.map((p) => (
                <li key={p.rest} className="flex gap-3 text-[15px] leading-snug">
                  <Check className="mt-px size-5 flex-none text-accent" strokeWidth={1.8} aria-hidden />
                  <span>
                    {p.strong && <strong className="font-semibold">{p.strong}</strong>}
                    {p.rest}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <form
          noValidate
          onSubmit={submit}
          className="flex min-w-0 flex-[1_1_420px] flex-col gap-4 rounded-[18px] border border-line bg-white p-6 shadow-[0_12px_32px_rgba(15,42,51,0.08)] sm:p-7"
        >
          {note && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{note}</p>}
          {stage === 'form' ? (
            <>
              {!signIn && (
                <>
                  <div>
                    <label htmlFor={ids.school} className={LABEL}>{nameLabel}</label>
                    <input id={ids.school} className={FIELD} value={schoolName} autoComplete="organization" onChange={(e) => setSchoolName(e.target.value)} />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <div className="min-w-0 flex-[1_1_160px]">
                      <label htmlFor={ids.name} className={LABEL}>{SAVE.yourName}</label>
                      <input id={ids.name} className={FIELD} value={personName} autoComplete="name" onChange={(e) => setPersonName(e.target.value)} />
                    </div>
                    <div className="min-w-0 flex-[1_1_160px]">
                      <label htmlFor={ids.role} className={LABEL}>{SAVE.role}</label>
                      <select id={ids.role} className={`${selectClass} min-h-[46px] text-[15px]`} value={role} onChange={(e) => setRole(e.target.value)}>
                        {roles.map((r) => <option key={r}>{r}</option>)}
                      </select>
                    </div>
                  </div>
                </>
              )}
              <div>
                <label htmlFor={ids.email} className={LABEL}>{SAVE.email}</label>
                <input
                  id={ids.email}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className={FIELD}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {!signIn && (
                <label htmlFor={ids.consent} className="flex cursor-pointer items-start gap-2.5 text-sm leading-snug text-slate-600">
                  <input
                    id={ids.consent}
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-px size-[18px] flex-none cursor-pointer accent-accent"
                  />
                  {SAVE.consent}
                </label>
              )}
              <button type="submit" disabled={working} className={`${BTN_PRIMARY} min-h-[52px] rounded-xl text-base`}>
                {busy ? SAVE.sending : SAVE.sendCode}
              </button>
              {!signIn && <p className="text-[13px] leading-normal text-slate-500">{SAVE.emailNote}</p>}
            </>
          ) : (
            <>
              <h2 className="font-display text-[22px] font-semibold">{SAVE.checkTitle}</h2>
              <p className="text-[15px] leading-relaxed text-slate-600">{SAVE.sentTo(email.trim())}</p>
              <div>
                <label htmlFor={ids.code} className={LABEL}>{SAVE.code}</label>
                <input
                  id={ids.code}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  className={`${inputClass} min-h-14 text-2xl font-medium tracking-[0.4em]`}
                  value={code}
                  aria-describedby={`${ids.code}-hint`}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <p id={`${ids.code}-hint`} className="mt-1 text-xs text-slate-500">{SAVE.codeHint}</p>
              </div>
              <button type="submit" disabled={working} className={`${BTN_PRIMARY} min-h-[52px] rounded-xl text-base`}>
                {building ? words.building : busy ? (signIn ? SIGN_IN.signingIn : SAVE.checkingCode) : signIn ? SIGN_IN.submit : SAVE.build(thing)}
              </button>
              <div className="flex flex-wrap gap-x-5">
                <button type="button" disabled={working} onClick={() => void sendCode(true)} className={BTN_LINK}>{SAVE.resend}</button>
                <button
                  type="button"
                  disabled={working}
                  onClick={() => {
                    setStage('form')
                    setCode('')
                    setError(null)
                    setInfo(null)
                  }}
                  className={BTN_LINK}
                >
                  {SAVE.otherEmail}
                </button>
              </div>
            </>
          )}
          <div aria-live="polite">
            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            {info && <p className="text-sm text-cyan-800">{info}</p>}
          </div>
        </form>
      </div>
    </div>
  )
}
