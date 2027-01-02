'use client'
import { useState, type FormEvent, type ReactNode } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { highSchoolMessage, type HighSchoolAnswers } from '@/lib/marketing/highSchoolMessage'
import { Honeypot, NotSent, field } from './formParts'
import { ArrowDisc, buttonStyles, cx } from './ui'
import { useContactSend } from './useContactSend'

const CREDITS = ['Yes', 'We’re applying', 'No']
const TERMS = ['Semesters', 'Full year', 'Quadmesters', 'Not sure yet']

const EMPTY: HighSchoolAnswers = { school: '', role: '', credits: '', terms: '', students: '', now: '', notify: false }

function Labelled({ id, label, optional, children }: { id: string; label: string; optional?: boolean; children: ReactNode }) {
  return (
    <div className="grid content-start gap-2">
      <label htmlFor={id} className="font-medium text-ink">
        {label}
        {optional && <span className="font-normal text-slate-500"> (optional)</span>}
      </label>
      {children}
    </div>
  )
}

/** "Tell us what you need", for a school with Grades 9 to 12. It arrives as a message, like the contact form. */
export default function HighSchoolForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [answers, setAnswers] = useState(EMPTY)
  const { status, error, website, setWebsite, send } = useContactSend('high_school_sent')

  const set = <K extends keyof HighSchoolAnswers>(key: K, value: HighSchoolAnswers[K]) => setAnswers((a) => ({ ...a, [key]: value }))

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    void send({ name, email, message: highSchoolMessage(answers) })
  }

  if (status === 'sent') {
    return (
      <div role="status" className="grid justify-items-start gap-3 py-6">
        <CheckCircle2 aria-hidden strokeWidth={1.75} className="size-9 text-brand-ink" />
        <p className="text-2xl font-semibold tracking-[-0.02em] text-ink">Thank you.</p>
        <p className="leading-relaxed text-slate-600">
          We read every one of these, and we’ll write back if we have a question.
          {answers.notify && ' We’ll email you when high school opens.'}
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Labelled id="hs-name" label="Your name">
          <input id="hs-name" name="name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} className={field} />
        </Labelled>
        <Labelled id="hs-email" label="Email">
          <input id="hs-email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
        </Labelled>
        <Labelled id="hs-school" label="School">
          <input id="hs-school" name="organization" autoComplete="organization" required value={answers.school} onChange={(e) => set('school', e.target.value)} className={field} />
        </Labelled>
        <Labelled id="hs-role" label="Your role" optional>
          <input id="hs-role" name="role" autoComplete="organization-title" value={answers.role} onChange={(e) => set('role', e.target.value)} className={field} />
        </Labelled>
        <Labelled id="hs-credits" label="Do you grant credits toward the OSSD?">
          <select id="hs-credits" name="credits" required value={answers.credits} onChange={(e) => set('credits', e.target.value)} className={field}>
            <option value="" disabled>Choose one</option>
            {CREDITS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Labelled>
        <Labelled id="hs-terms" label="How is your year divided?">
          <select id="hs-terms" name="terms" required value={answers.terms} onChange={(e) => set('terms', e.target.value)} className={field}>
            <option value="" disabled>Choose one</option>
            {TERMS.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Labelled>
        <div className="sm:col-span-2">
          <Labelled id="hs-students" label="About how many students in Grades 9 to 12?" optional>
            <input id="hs-students" name="students" inputMode="numeric" maxLength={20} value={answers.students} onChange={(e) => set('students', e.target.value)} className={cx(field, 'sm:max-w-[12rem]')} />
          </Labelled>
        </div>
      </div>
      <Labelled id="hs-now" label="What do you use now, and what’s the worst part of it?">
        <textarea id="hs-now" name="now" rows={4} required value={answers.now} onChange={(e) => set('now', e.target.value)} className={cx(field, 'resize-y')} />
      </Labelled>
      <label className="flex items-start gap-3 leading-relaxed text-slate-700">
        <input type="checkbox" checked={answers.notify} onChange={(e) => set('notify', e.target.checked)} className="mt-1 size-5 shrink-0 accent-brand-ink" />
        <span>Email me when high school opens. You can ask us to stop at any time.</span>
      </label>
      <Honeypot value={website} onChange={setWebsite} />
      {status === 'error' && <NotSent error={error} />}
      <button type="submit" disabled={status === 'sending'} className={cx(buttonStyles.primary, 'w-full disabled:opacity-60 sm:w-fit')}>
        {status === 'sending' ? 'Sending…' : 'Send'}
        <ArrowDisc />
      </button>
    </form>
  )
}
