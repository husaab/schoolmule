'use client'

import React, { useState, useEffect, Suspense, FC } from 'react'
import { useForm, SubmitHandler } from 'react-hook-form'
import Link from 'next/link'
import Image from 'next/image'
import { login } from '@/services/authService'
import { isApiError } from '@/services/apiClient'
import { startSession } from '@/services/sessionSync'
import type { LoginResponse } from '@/services/types/auth'
import type { SignInQuestion } from '@/services/types/twoStep'
import SignInCode from '@/components/twoStep/SignInCode'
import { asksForCode } from '@/lib/twoStep'
import GoogleSignIn from '@/components/auth/GoogleSignIn'
import StartLink from '@/components/marketing/StartLink'
import { LOGIN_NOTICE_PARAM, loginNoticeFor } from '@/lib/loginNotice'
import { landingFor } from '@/lib/authRouting'
import { useRouter, useSearchParams } from 'next/navigation'
import { useNotificationStore } from '@/store/useNotificationStore'
import NavBar from '@/components/prenavbar/navbar/Navbar'
import {
  EyeIcon,
  EyeSlashIcon,
  EnvelopeIcon,
  LockClosedIcon,
  AcademicCapIcon,
  ChartBarIcon,
  UserGroupIcon,
  DocumentTextIcon,
  CheckCircleIcon,
  InformationCircleIcon
} from '@heroicons/react/24/outline'

interface LoginFormInputs {
  email: string
  password: string
}

// Why the user was sent here (lib/loginNotice), from the ?notice= value
// sessionExpiry sets. It lives in the URL because the forced sign-out is a
// hard navigation, which drops the in-memory toast store. Needs a Suspense
// boundary (useSearchParams). The notice is captured once so it survives
// stripping the param from the URL.
const LoginNotice: FC = () => {
  const searchParams = useSearchParams()
  const [notice] = useState(() => loginNoticeFor(searchParams.get(LOGIN_NOTICE_PARAM)))

  useEffect(() => {
    if (!notice) return
    // Strip the param so a refresh or a bookmark doesn't repeat the notice.
    const params = new URLSearchParams(window.location.search)
    params.delete(LOGIN_NOTICE_PARAM)
    const query = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`)
  }, [notice])

  if (!notice) return null
  const warning = notice.tone === 'warning'
  const Icon = warning ? InformationCircleIcon : CheckCircleIcon
  return (
    <div
      role="status"
      className={`mb-6 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
        warning ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'
      }`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${warning ? 'text-amber-600' : 'text-emerald-600'}`} aria-hidden="true" />
      <p>
        {notice.text}
        {notice.link && (
          <>
            {' '}
            <Link href={notice.link.href} className="font-semibold underline underline-offset-2">{notice.link.label}</Link>.
          </>
        )}
      </p>
    </div>
  )
}

// A wrong email or password stays one vague message. Verdicts the person can
// act on keep the server's words: a student whose school hasn't turned
// sign-in on (403 with a code), two accounts differing only by capitals
// (409 EMAIL_AMBIGUOUS), an archived account (403), too many attempts (429).
const signInFailureMessage = (err: unknown): string =>
  isApiError(err) && (err.code || [403, 409, 429].includes(err.status)) && err.message
    ? err.message
    : 'Login failed, invalid email or password'

// An account with no password of its own (Google, Apple or an invite not taken
// up) is told how to get in: two sentences, so they stay up long enough to read.
const signInFailureDuration = (err: unknown): number | undefined =>
  isApiError(err) && err.code === 'PASSWORD_NOT_SET' ? 10_000 : undefined

const features = [
  { icon: AcademicCapIcon, text: 'Student Management' },
  { icon: ChartBarIcon, text: 'Grade Tracking' },
  { icon: UserGroupIcon, text: 'Parent Portal' },
  { icon: DocumentTextIcon, text: 'Report Cards' }
]

const LoginPage: FC = () => {
  const finishSignIn = useFinishSignIn()
  // The password was right, and a code is needed too (two-step sign-in).
  const [question, setQuestion] = useState<SignInQuestion | null>(null)

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Navigation Bar */}
      <NavBar />

      {/* Left Side - Branding (full height, behind navbar) */}
      <div className="hidden lg:flex lg:w-1/2 fixed left-0 top-0 bottom-0 bg-deep overflow-hidden">

          <div className="relative z-10 flex flex-col justify-center px-12 xl:px-16">
            {/* Logo */}

            <h1 className="text-4xl xl:text-5xl font-bold text-white mb-6 leading-tight">
              Welcome back to<br />
              <span className="text-cyan-200">SchoolMule</span>
            </h1>

            <p className="text-lg text-cyan-100 mb-10 max-w-md leading-relaxed">
              Sign in to access your dashboard, manage students, track grades, and connect with parents.
            </p>

            {/* Feature list */}
            <div className="grid grid-cols-2 gap-4">
              {features.map((feature) => (
                <div
                  key={feature.text}
                  className="flex items-center gap-3 bg-white/10 rounded-xl px-4 py-3"
                >
                  <feature.icon className="w-5 h-5 text-cyan-200" />
                  <span className="text-sm font-medium text-white">{feature.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

      {/* Right Side - Form */}
      <div className="w-full lg:w-1/2 lg:ml-[50%] flex flex-col min-h-screen">
        {/* Mobile Header - Gradient Bar with Welcome Text */}
        <div className="lg:hidden bg-accent pt-40 pb-6 px-6">
          <h1 className="text-2xl font-bold text-white">
            Welcome back to
            <span className="text-cyan-200"> SchoolMule</span>
          </h1>
        </div>

        <div className="flex-1 flex items-start lg:items-center justify-center px-6 pt-20 pb-8 lg:py-6 lg:px-12 bg-slate-50">
            <div className="w-full max-w-md">
              {question ? (
                <SignInCode question={question} onSignedIn={finishSignIn} onBack={() => setQuestion(null)} />
              ) : (
                <>
                  <div className="text-center lg:text-left mb-6">
                    <h2 className="text-2xl lg:text-3xl font-bold text-slate-900 mb-2">
                      Sign in to your account
                    </h2>
                    <p className="text-slate-600 text-sm lg:text-base">
                      Enter your credentials to access your dashboard
                    </p>
                  </div>

                  <Suspense fallback={null}>
                    <LoginNotice />
                  </Suspense>
                  <LoginForm onSignedIn={finishSignIn} onCodeNeeded={setQuestion} />

                  <p className="text-center mt-8 text-sm text-slate-600">
                    Don&apos;t have an account?{' '}
                    <Link href="/signup" className="text-cyan-600 hover:text-cyan-700 font-semibold">
                      Sign up
                    </Link>{' '}
                    or{' '}
                    <StartLink from="login" variant="plain" className="text-cyan-600 hover:text-cyan-700 font-semibold">
                      start your school
                    </StartLink>
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
    </div>
  )
}

// Password, code and Google sign-ins finish the same way.
function useFinishSignIn() {
  const router = useRouter()
  const showNotification = useNotificationStore(state => state.showNotification)
  return (data: LoginResponse['data']) => {
    const user = startSession(data)
    showNotification('Logged in successfully', 'success')

    // Same decision AuthGuard makes when it sees a signed-in user on
    // /login, so the two navigations always agree.
    const next = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('next') : null
    router.replace(landingFor(user, next))
  }
}

interface LoginFormProps {
  onSignedIn: (data: LoginResponse['data']) => void
  onCodeNeeded: (question: SignInQuestion) => void
}

const LoginForm: FC<LoginFormProps> = ({ onSignedIn, onCodeNeeded }) => {
  const showNotification = useNotificationStore(state => state.showNotification)
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<LoginFormInputs>()

  const onSubmit: SubmitHandler<LoginFormInputs> = async data => {
    try {
      const response = await login(data)
      if (asksForCode(response.data)) onCodeNeeded(response.data.twoStep)
      else if (response.success) onSignedIn(response.data)
    } catch (err) {
      showNotification(signInFailureMessage(err), 'error', signInFailureDuration(err))
    }
  }

  return (
    <div className="space-y-5">
      <GoogleSignIn intent="login" dividerLabel="or sign in with email" onSignedIn={onSignedIn} />
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
        {/* Email Field */}
        <div>
          <label htmlFor="email" className="block text-sm font-semibold text-slate-700 mb-2">
            Email Address
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <EnvelopeIcon className="w-5 h-5 text-slate-400" />
            </div>
            <input
              id="email"
              type="email"
              placeholder="you@school.edu"
              {...register('email', { required: 'Email is required' })}
              className="w-full pl-12 pr-4 py-3 text-slate-800 bg-white border-2 border-slate-200 rounded-xl focus:border-cyan-500 focus:ring-0 focus:outline-none transition-colors placeholder:text-slate-400"
            />
          </div>
          {errors.email && (
            <p className="text-red-500 text-sm mt-1.5">{errors.email.message}</p>
          )}
        </div>

        {/* Password Field */}
        <div>
          <label htmlFor="password" className="block text-sm font-semibold text-slate-700 mb-2">
            Password
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <LockClosedIcon className="w-5 h-5 text-slate-400" />
            </div>
            <input
              id="password"
              placeholder="••••••••"
              type={showPassword ? 'text' : 'password'}
              {...register('password', { required: 'Password is required' })}
              className="w-full pl-12 pr-12 py-3 text-slate-800 bg-white border-2 border-slate-200 rounded-xl focus:border-cyan-500 focus:ring-0 focus:outline-none transition-colors placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => setShowPassword(prev => !prev)}
              className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              {showPassword ? (
                <EyeIcon className="w-5 h-5" />
              ) : (
                <EyeSlashIcon className="w-5 h-5" />
              )}
            </button>
          </div>
          {errors.password && (
            <p className="text-red-500 text-sm mt-1.5">{errors.password.message}</p>
          )}
        </div>

        {/* Forgot Password Link */}
        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-sm text-cyan-600 hover:text-cyan-700 font-medium"
          >
            Forgot your password?
          </Link>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3.5 px-4 bg-accent text-white font-semibold rounded-xl hover:bg-accent-strong transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isSubmitting ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Signing in...
            </span>
          ) : (
            'Sign In'
          )}
        </button>
      </form>
    </div>
  )
}

export default LoginPage
