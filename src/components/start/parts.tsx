'use client'

// Small pieces the steps of /start share: field and button looks, a step's
// heading, and a refusal said in words with the way on.

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRightIcon } from '@heroicons/react/24/outline'
import { isApiError } from '@/services/apiClient'
import { startErrorText, wrongCodeText } from '@/lib/schoolStart'

export const labelClass = 'mb-2 block text-sm font-semibold text-slate-700'
export const linkClass = 'font-semibold text-cyan-600 hover:text-cyan-700'
export const fieldClass = (invalid: boolean) =>
  `w-full rounded-xl border-2 bg-white px-4 py-3 text-base text-slate-800 transition-colors placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none focus:ring-0 ${invalid ? 'border-rose-600' : 'border-slate-200'}`

const bigButton =
  'flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-xl px-4 text-base font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60'
export const primaryClass = `${bigButton} gap-2.5 bg-accent text-on-accent hover:bg-accent-strong`
export const quietClass = `${bigButton} gap-3 border-2 border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50`

export const Spinner = () => (
  <svg className="h-5 w-5 shrink-0 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
  </svg>
)

/** A step's one main button. */
export function SubmitButton({ busy, busyLabel, disabled, children }: { busy: boolean; busyLabel: string; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="submit" disabled={busy || disabled} className={primaryClass}>
      {busy ? <Spinner /> : null}
      {busy ? busyLabel : children}
      {busy ? null : <ArrowRightIcon className="h-4 w-4" aria-hidden="true" />}
    </button>
  )
}

export function StepHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-2 text-2xl font-bold text-slate-900 lg:text-3xl">{title}</h2>
      <p className="text-base text-slate-600">{children}</p>
    </div>
  )
}

export function FieldError({ id, children }: { id: string; children?: ReactNode }) {
  return children ? <p id={id} role="alert" className="mt-2 text-sm text-rose-600">{children}</p> : null
}

/** What went wrong with a call, ready to show. */
export interface Failure {
  code: string | null
  text: string
}

export function failureOf(err: unknown): Failure {
  if (!isApiError(err)) return { code: null, text: "We couldn't reach SchoolMule. Check your connection and try again." }
  if (err.code === 'CODE_WRONG') return { code: err.code, text: wrongCodeText((err.data as { attemptsLeft?: unknown } | null)?.attemptsLeft) }
  const said = err.status < 500 && err.message ? err.message : 'Something went wrong. Please try again.'
  return { code: err.code, text: startErrorText(err.code, said) }
}

// The words in a refusal's sentence (lib/schoolStart) that lead somewhere.
export const WAYS_ON: Record<string, { words: string; href: string }> = {
  ACCOUNT_EXISTS: { words: 'Sign in instead', href: '/login' },
  SIGNUPS_FULL: { words: 'book a demo', href: '/demo' },
}

export function FailureNote({ failure }: { failure: Failure | null }) {
  if (!failure) return null
  const way = failure.code ? WAYS_ON[failure.code] : undefined
  const [before, after] = way ? failure.text.split(way.words) : [failure.text]
  return (
    <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
      {before}
      {way && after !== undefined && (
        <>
          <Link href={way.href} className="font-semibold underline underline-offset-2">{way.words}</Link>
          {after}
        </>
      )}
    </p>
  )
}

/** Opens beside the form, so nothing typed (or a picked logo) is lost. */
export function TermsLinks() {
  return (
    <>
      <Link href="/terms" target="_blank" rel="noopener" className={linkClass}>Terms</Link>
      {' and '}
      <Link href="/privacy" target="_blank" rel="noopener" className={linkClass}>Privacy Policy</Link>
    </>
  )
}
