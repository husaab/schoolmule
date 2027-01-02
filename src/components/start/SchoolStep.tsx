'use client'

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import LogoPicker, { type LogoChoice } from '@/components/branding/LogoPicker'
import { cleanSchoolName, HEARD_FROM } from '@/lib/observeSchools'
import {
  asksForPassword, defaultLinkName, isPasswordRefusal, linkNameError, linkNameStatus, LOGO_AGAIN, refusedNameText, schoolNameProblem, schoolProblems, SIZE_BANDS, START_GRADES, startPasswordError, startSchoolYear, TERM_SPLITS,
  type LinkNameAnswer, type SchoolDraft, type SchoolProblems,
} from '@/lib/schoolStart'
import { isApiError } from '@/services/apiClient'
import { checkLinkName } from '@/services/schoolSignupService'
import type { CreateSchoolRequest } from '@/services/types/schoolSignup'
import LinkNameField from './LinkNameField'
import {
  type Failure, FailureNote, failureOf, fieldClass, FieldError, labelClass, linkClass, StepHeading, SubmitButton, TermsLinks,
} from './parts'
import StartPassword, { focusPassword } from './StartPassword'

export type NewSchool = Omit<CreateSchoolRequest, 'ticket' | 'acceptTerms'>

interface Props {
  email: string
  ticket: string
  draft: SchoolDraft
  onChange: (patch: Partial<SchoolDraft>) => void
  logo: LogoChoice
  /** One was picked, and a refresh lost it. */
  logoLost: boolean
  onLogo: (choice: LogoChoice) => void
  /** A code proved the email, so the account needs a password. */
  needsPassword: boolean
  password: string
  onPassword: (password: string) => void
  creating: boolean
  /** Makes the school and leaves the page; throws when it is refused. */
  onCreate: (school: NewSchool) => Promise<void>
  onDifferentEmail: () => void
  /** True when the flow has dealt with a refusal itself. Keep it stable. */
  onRefused: (err: unknown) => boolean
}

const CHECK_PAUSE_MS = 500

/** Asks the server about a link name, and the school's name with it, after a pause in typing. */
function useLinkNameAnswer(ticket: string, name: string, linkName: string, onRefused: Props['onRefused']) {
  const [answer, setAnswer] = useState<LinkNameAnswer | null>(null)
  const school = cleanSchoolName(name)
  const ask = !schoolNameProblem(school) && !linkNameError(linkName)
  useEffect(() => {
    if (!ask) return
    let current = true
    const timer = setTimeout(() => {
      checkLinkName({ ticket, name: school, linkName }).then(
        (checked) => { if (current) setAnswer({ ...checked, linkName }) },
        (err) => {
          if (!current || onRefused(err)) return
          const badName = isApiError(err) && err.code === 'BAD_NAME' ? { name: school, text: err.message } : undefined
          setAnswer({ linkName, failed: true, badName })
        },
      )
    }, CHECK_PAUSE_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [ask, ticket, school, linkName, onRefused])
  return [answer, setAnswer] as const
}

/** A tick box or a choice drawn as a chip. */
function Chip({ id, type, name, checked, onChange, className, children }: {
  id: string; type: 'checkbox' | 'radio'; name: string; checked: boolean; onChange: () => void; className: string; children: ReactNode
}) {
  return (
    <label
      className={`relative grid cursor-pointer place-items-center rounded-xl text-[15px] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${className} ${
        checked ? 'bg-accent-soft font-semibold text-cyan-800 ring-[1.5px] ring-inset ring-accent' : 'bg-white font-medium text-slate-700 ring-2 ring-inset ring-slate-200 hover:ring-slate-300'
      }`}
    >
      <input id={id} type={type} name={name} checked={checked} onChange={onChange} className="sr-only" />
      <span>{children}</span>
    </label>
  )
}

// Where to put someone when a part of the form is missing, in the form's order.
const FIELDS: [keyof SchoolProblems, string][] = [
  ['name', 'start-school'], ['linkName', 'start-link'], ['grades', 'start-grade-JK'], ['sizeBand', 'start-size-under_50'], ['password', 'start-password'], ['terms', 'start-terms'],
]

/** Step 2: what the school is called and roughly what it looks like. */
export default function SchoolStep({
  email, ticket, draft, onChange: saveDraft, logo, logoLost, onLogo, needsPassword, password, onPassword, creating, onCreate, onDifferentEmail, onRefused,
}: Props) {
  const [agreed, setAgreed] = useState(false)
  const [tried, setTried] = useState(false)
  const [nameLeft, setNameLeft] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const year = useMemo(() => startSchoolYear(new Date()), [])

  // Whether its field is here, and whether they opened it themselves. It stays once it is, whatever is typed.
  const [asking, setAsking] = useState<'no' | 'yes' | 'opened'>(() => (asksForPassword(needsPassword, password) ? 'yes' : 'no'))
  // What the server said about the password. It can also be the one to say that one is needed.
  const [refusedPassword, setRefusedPassword] = useState<Failure | null>(null)
  const [needed, setNeeded] = useState(needsPassword)
  // Once the field is drawn and the form works again.
  useEffect(() => { if (refusedPassword && !creating) focusPassword() }, [refusedPassword, creating])

  // A refusal is about what was sent, so it goes once something changes.
  const onChange = (patch: Partial<SchoolDraft>) => {
    setFailure(null)
    saveDraft(patch)
  }

  const linkName = draft.linkName ?? defaultLinkName(draft.name)
  const [answer, setAnswer] = useLinkNameAnswer(ticket, draft.name, linkName, onRefused)
  const named = !schoolNameProblem(draft.name)
  const link = linkNameStatus(linkName, answer)
  // Said as soon as the server answers, not only once they press Create.
  const refusedName = refusedNameText(draft.name, answer)
  const wrongPassword = asking === 'no' ? null : startPasswordError(password, needed)
  const allProblems = (): SchoolProblems => ({ ...schoolProblems(draft, link, agreed), ...(refusedName && { name: refusedName }), ...(wrongPassword && { password: wrongPassword }) })
  const problems: SchoolProblems = tried ? allProblems() : refusedName ? { name: refusedName } : {}

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (creating) return
    setTried(true)
    setFailure(null)
    setRefusedPassword(null)
    const wrong = allProblems()
    const first = FIELDS.find(([field]) => wrong[field])
    if (first || !draft.sizeBand) {
      // After this render: a link that can't be made from the name opens its field.
      requestAnimationFrame(() => document.getElementById(first?.[1] ?? '')?.focus())
      return
    }
    try {
      await onCreate({ schoolName: cleanSchoolName(draft.name), linkName, grades: draft.grades, sizeBand: draft.sizeBand, termCount: draft.termCount, ...(password && { password }), ...(draft.heardFrom && { heardFrom: draft.heardFrom }) })
    } catch (err) {
      if (onRefused(err)) return
      const next = failureOf(err)
      if (isPasswordRefusal(next.code)) {
        if (next.code === 'PASSWORD_NEEDED') setNeeded(true)
        setAsking('yes')
        return setRefusedPassword(next)
      }
      setFailure(next)
      // Someone took it a moment ago.
      if (next.code === 'LINK_TAKEN') {
        const { suggestion } = ((err as { data?: { suggestion?: string | null } }).data ?? {})
        setAnswer({ linkName, available: false, reason: 'taken', suggestion: suggestion ?? null })
      }
    }
  }

  const toggleGrade = (grade: string) => {
    const on = new Set(draft.grades)
    if (!on.delete(grade)) on.add(grade)
    onChange({ grades: START_GRADES.filter((g) => on.has(g)) })
  }

  return (
    <form onSubmit={submit} noValidate>
      <fieldset disabled={creating} className="min-w-0 space-y-6">
        <legend className="sr-only">Your school</legend>
        <StepHeading title="Tell us about your school">
          A few quick things to set it up. You’ll sign in as <strong className="break-words font-semibold text-slate-900">{email}</strong>.{' '}
          <button type="button" onClick={onDifferentEmail} className={`${linkClass} cursor-pointer`}>Use a different email</button>
        </StepHeading>

        <div>
          <label htmlFor="start-school" className={labelClass}>School name</label>
          <input
            id="start-school"
            type="text"
            autoComplete="organization"
            autoFocus
            required
            value={draft.name}
            onChange={(e) => onChange({ name: e.target.value })}
            onBlur={() => setNameLeft(true)}
            aria-invalid={Boolean(problems.name) || undefined}
            aria-describedby={problems.name ? 'start-school-error' : undefined}
            className={fieldClass(Boolean(problems.name))}
          />
          <FieldError id="start-school-error">{problems.name}</FieldError>
        </div>

        <LinkNameField
          linkName={linkName}
          // Nothing is asked until there is a school name.
          status={link === 'checking' && !named ? 'unknown' : link}
          suggestion={answer && 'suggestion' in answer ? answer.suggestion : null}
          showProblem={named && (nameLeft || tried)}
          onChange={(value) => onChange({ linkName: value })}
        />

        <fieldset aria-describedby={problems.grades ? 'start-grades-error' : undefined}>
          <legend className={labelClass}>Grades you teach</legend>
          <div className="flex flex-wrap gap-2">
            {START_GRADES.map((grade) => (
              <Chip key={grade} id={`start-grade-${grade}`} type="checkbox" name="grades" checked={draft.grades.includes(grade)} onChange={() => toggleGrade(grade)} className="h-10 min-w-11 px-2.5">
                {/^\d/.test(grade) && <span className="sr-only">Grade </span>}
                {grade}
              </Chip>
            ))}
          </div>
          <FieldError id="start-grades-error">{problems.grades}</FieldError>
        </fieldset>

        <fieldset aria-describedby={problems.sizeBand ? 'start-size-error' : undefined}>
          <legend className={labelClass}>About how many students?</legend>
          <div className="flex flex-wrap gap-2">
            {SIZE_BANDS.map(({ value, label }) => (
              <Chip key={value} id={`start-size-${value}`} type="radio" name="size" checked={draft.sizeBand === value} onChange={() => onChange({ sizeBand: value })} className="h-11 flex-[1_1_90px] px-2">
                {label}
              </Chip>
            ))}
          </div>
          <FieldError id="start-size-error">{problems.sizeBand}</FieldError>
        </fieldset>

        <fieldset aria-describedby="start-term-dates">
          <legend className={labelClass}>How is your school year split?</legend>
          <div className="flex flex-wrap gap-2">
            {TERM_SPLITS.map(({ value, label }) => (
              <Chip key={value} id={`start-term-count-${value}`} type="radio" name="term-count" checked={draft.termCount === value} onChange={() => onChange({ termCount: value })} className="h-11 flex-[1_1_90px] px-2">
                {label}
              </Chip>
            ))}
          </div>
          <p id="start-term-dates" className="mt-2 text-sm text-slate-600">
            {TERM_SPLITS.find((t) => t.value === draft.termCount)?.dates.join(', ')}. You can change the dates later.
          </p>
        </fieldset>

        <div>
          <p className={labelClass}>School logo <span className="font-medium text-slate-500">(optional)</span></p>
          <LogoPicker
            code={null}
            name={cleanSchoolName(draft.name)}
            currentUrl={null}
            choice={logo}
            onChange={onLogo}
            hint="Shown on your sign-up page, emails and report cards."
          />
          {logoLost && <p role="status" className="mt-2 text-sm font-medium text-amber-800">{LOGO_AGAIN}</p>}
        </div>

        <p className="text-sm text-slate-600">School year {year} · Built for Ontario schools, JK to Grade 12</p>

        {asking !== 'no' ? (
          <StartPassword
            label="Password"
            lead={needed ? 'Choose a password for your account.' : 'So you can also sign in with your email.'}
            optional={!needed}
            email={email}
            value={password}
            onChange={(next) => { setRefusedPassword(null); onPassword(next) }}
            // Once the school is made the password is let go of, while this may still be here: that is no mistake of theirs.
            error={creating ? null : refusedPassword?.text ?? problems.password}
            autoFocus={asking === 'opened'}
          />
        ) : !needed && (
          <button type="button" onClick={() => setAsking('opened')} className={`${linkClass} cursor-pointer text-sm`}>Add a password too</button>
        )}

        <div>
          <label htmlFor="start-heard" className={labelClass}>How did you hear about SchoolMule? <span className="font-medium text-slate-500">(optional)</span></label>
          <select id="start-heard" value={draft.heardFrom} onChange={(e) => onChange({ heardFrom: e.target.value })} className={`${fieldClass(false)} cursor-pointer`}>
            <option value="">Choose one</option>
            {HEARD_FROM.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>

        <div>
          <label htmlFor="start-terms" className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
            <input
              id="start-terms"
              type="checkbox"
              required
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              aria-invalid={Boolean(problems.terms) || undefined}
              aria-describedby={problems.terms ? 'start-terms-error' : undefined}
              className="h-5 w-5 shrink-0 cursor-pointer accent-accent"
            />
            <span>I agree to the <TermsLinks /> on behalf of my school</span>
          </label>
          <FieldError id="start-terms-error">{problems.terms}</FieldError>
        </div>

        <FailureNote failure={failure} />
        <SubmitButton busy={creating} busyLabel="Creating your school…">Create my school</SubmitButton>
      </fieldset>
    </form>
  )
}
