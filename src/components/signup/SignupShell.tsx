'use client'

// Shared frames for the signup flow. SignupFrame is the branding panel plus a
// content column; SignupShell adds the per-school lockup. Pages only decide
// the copy variant and the content.

import { FC, ReactNode, useState } from 'react'
import Link from 'next/link'
import NavBar from '@/components/prenavbar/navbar/Navbar'
import SchoolLogo from '@/components/branding/SchoolLogo'
import { getSchoolName, type SignupSchool } from '@/lib/schoolUtils'
import { ArrowLeftIcon, CheckIcon } from '@heroicons/react/24/outline'
import { SIGNUP_COPY, type SignupVariant } from './signupCopy'

interface SignupFrameProps {
  variant: SignupVariant
  /** Width of the right-hand column. */
  maxWidth?: 'max-w-lg' | 'max-w-xl'
  /** The "Already have an account? Sign in" line underneath. /start has its own way out instead. */
  signInLine?: boolean
  children: ReactNode
}

/**
 * The frame every signup step shares: branding panel on the left, content on
 * the right, "already have an account" underneath. The directory uses it
 * directly; per-school pages wrap it with SignupShell to add the school lockup.
 */
export const SignupFrame: FC<SignupFrameProps> = ({ variant, maxWidth = 'max-w-lg', signInLine = true, children }) => {
  const copy = SIGNUP_COPY[variant]
  return (
    <div className="min-h-screen flex bg-slate-50">
      <NavBar />

      {/* Left: branding */}
      <div className="hidden lg:flex lg:w-5/12 fixed left-0 top-0 bottom-0 bg-deep overflow-hidden">

        <div className="relative z-10 flex flex-col justify-center px-12 xl:px-16">
          <h1 className="text-4xl xl:text-5xl font-bold text-white mb-6 leading-tight">
            {copy.heading}
            <br />
            <span className="text-cyan-200">{copy.accent}</span>
          </h1>
          <p className="text-lg text-cyan-100 mb-10 max-w-md leading-relaxed">{copy.blurb}</p>
          <div className="space-y-4">
            {copy.benefits.map((benefit) => (
              <div key={benefit} className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                  <CheckIcon className="w-4 h-4 text-cyan-200" />
                </div>
                <span className="text-white/90">{benefit}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: content */}
      <div className="w-full lg:w-7/12 lg:ml-[41.666667%] flex flex-col min-h-screen">
        <div className="lg:hidden bg-deep pt-40 pb-6 px-6">
          <h1 className="text-2xl font-bold text-white">
            {copy.heading} <span className="text-cyan-200">{copy.accent}</span>
          </h1>
        </div>

        <div className="flex-1 flex items-start lg:items-center justify-center px-6 pt-6 pb-8 lg:pt-32 lg:px-12 bg-slate-50">
          <div className={`w-full ${maxWidth}`}>
            {children}

            {signInLine && (
              <p className="text-center mt-6 text-sm text-slate-600">
                Already have an account?{' '}
                <Link href="/login" className="text-cyan-600 hover:text-cyan-700 font-semibold">
                  Sign in
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

interface SignupShellProps {
  school: SignupSchool
  variant: SignupVariant
  /** Where the back link goes and what it says. */
  back: { href: string; label: string }
  children: ReactNode
}

/** SignupFrame plus the back link and the school lockup, for per-school pages. */
const SignupShell: FC<SignupShellProps> = ({ school, variant, back, children }) => {
  const copy = SIGNUP_COPY[variant]
  const schoolName = school.name?.trim() || getSchoolName(school.schoolCode)

  return (
    <SignupFrame variant={variant}>
      <Link
        href={back.href}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 font-medium mb-5"
      >
        <ArrowLeftIcon className="w-4 h-4" />
        {back.label}
      </Link>

      <div className="flex items-center gap-3 mb-6">
        <SchoolLogo schoolCode={school.schoolCode} logoUrl={school.logoUrl} name={schoolName} size={56} />
        <div>
          {copy.eyebrow && (
            <p className="text-xs text-slate-500 font-semibold">{copy.eyebrow}</p>
          )}
          <h2 className="text-xl lg:text-2xl font-bold text-slate-900 leading-tight">{schoolName}</h2>
        </div>
      </div>

      {children}
    </SignupFrame>
  )
}

export default SignupShell

/** A message in place of a school's page: the school couldn't be shown. */
const NoSchool: FC<{ title: string; text: string; children: ReactNode }> = ({ title, text, children }) => (
  <div className="min-h-screen flex flex-col bg-slate-50">
    <NavBar />
    <div className="flex-1 flex items-center justify-center px-6 pt-32 pb-12">
      <div className="text-center max-w-md">
        <h2 className="text-2xl font-bold text-slate-900 mb-2">{title}</h2>
        <p className="text-slate-600 text-sm mb-6">{text}</p>
        {children}
      </div>
    </div>
  </div>
)

const noSchoolButton = 'inline-block py-2.5 px-6 bg-accent text-on-accent font-semibold rounded-xl hover:bg-accent-strong transition-all'

/** No school to show for this link, shared by every slug page. It may be mistyped, or right for a school that is closed to sign-ups: the server answers the same, so this says both. */
export const UnknownSchool: FC = () => (
  <NoSchool title="This sign-up page isn't open" text="The link may be out of date, or the school may not be taking new sign-ups right now. Ask your school, or look for it in the directory.">
    <Link href="/signup" className={noSchoolButton}>Browse schools</Link>
  </NoSchool>
)

/** The school's link couldn't be checked (no connection, or the server didn't answer): it may well be right. */
export const UncheckedSchool: FC<{ onRetry: () => Promise<void> }> = ({ onRetry }) => {
  const [busy, setBusy] = useState(false)
  const again = async () => {
    setBusy(true)
    await onRetry()
    setBusy(false)
  }
  return (
    <NoSchool title="We couldn't check right now" text="Your school’s link may be fine. Try again.">
      <button type="button" onClick={() => void again()} disabled={busy} className={`${noSchoolButton} cursor-pointer disabled:cursor-default disabled:opacity-60`}>
        {busy ? 'Checking…' : 'Try again'}
      </button>
    </NoSchool>
  )
}
