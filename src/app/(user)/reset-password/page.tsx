'use client'

import { FC, useCallback, useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { validateResetToken, resetPassword, type InviteDetails } from '@/services/passwordService'
import { signOutLocally, startSession } from '@/services/sessionSync'
import type { LoginResponse } from '@/services/types/auth'
import NavBar from '@/components/prenavbar/navbar/Navbar'
import SchoolLogo from '@/components/branding/SchoolLogo'
import GoogleSignIn from '@/components/auth/GoogleSignIn'
import {
  EyeIcon,
  EyeSlashIcon,
  LockClosedIcon,
  ArrowLeftIcon,
  KeyIcon,
  ExclamationTriangleIcon
} from '@heroicons/react/24/outline'
import { CheckIcon } from '@heroicons/react/24/solid'
import { homeFor, landingFor, safeNextPath } from '@/lib/authRouting'
import { inviteRoleWords, minPasswordLength, passwordRuleFrom, resetFailure, resetPageKind, type PasswordRule } from '@/lib/passwordReset'
import { passwordSetText } from '@/lib/passwordSettings'

// checking → ready (the form), or one of three cards: a dead link, a school
// that signs in with Google only, or a check that never got an answer.
type LinkState =
  | { state: 'checking' }
  /** `account`: whose link it is, when they have no password yet. */
  | { state: 'ready'; rule: PasswordRule; account: InviteDetails | null }
  | { state: 'dead' }
  | { state: 'blocked'; message: string }
  | { state: 'unreachable'; message: string }

const UNREACHABLE = 'Check your connection and try again.'

const ResetPasswordPage: FC = () => {
  const searchParams = useSearchParams()
  const router = useRouter()
  const token = searchParams.get('token') || ''
  // Admin-created accounts land here from their invite email to set a first password.
  const isInvite = searchParams.get('invite') === '1'
  // Guardian invites from a teacher's message land in that thread after login.
  const next = safeNextPath(searchParams.get('next')) ?? ''
  const notify = useNotificationStore(s => s.showNotification)
  // Whoever is signed in here, not always the person the link belongs to.
  const user = useUserStore(s => s.user)
  const signedIn = Boolean(user.id)
  const home = homeFor(user)
  const canOpenSettings = signedIn && landingFor(user, '/settings') === '/settings'

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [link, setLink] = useState<LinkState>({ state: 'checking' })
  const rule: PasswordRule = link.state === 'ready' ? link.rule : 'standard'
  const minLength = minPasswordLength(rule)
  // Someone with no password yet is signed straight in once it is set. From an
  // invitation they see the school's logo and name, and may use Google instead.
  const account = link.state === 'ready' ? link.account : null
  const kind = resetPageKind(isInvite, account)
  const invite = kind === 'join' ? account : null

  const checkLink = useCallback(async () => {
    if (!token) {
      setLink({ state: 'dead' })
      return
    }
    setLink({ state: 'checking' })
    try {
      const response = await validateResetToken(token)
      setLink({ state: 'ready', rule: passwordRuleFrom(response.data?.passwordRule), account: response.data?.invite ?? null })
    } catch (err) {
      const failure = resetFailure(err)
      if (failure.kind === 'dead_link') setLink({ state: 'dead' })
      else if (failure.kind === 'blocked') setLink({ state: 'blocked', message: failure.message })
      else setLink({ state: 'unreachable', message: failure.kind === 'message' ? failure.message : UNREACHABLE })
    }
  }, [token])

  useEffect(() => {
    checkLink()
  }, [checkLink])

  // Signed in, with no link in the address: there is nothing to do here.
  const strayed = signedIn && !token
  useEffect(() => {
    if (strayed) router.replace(home)
  }, [strayed, home, router])

  // Setting a first password (or Continue with Google) opens the session here,
  // the way /login does. The link's owner takes over from whoever was signed
  // in: everything kept for that person goes first.
  const openSession = (data: LoginResponse['data']) => {
    if (signedIn) signOutLocally()
    const owner = startSession(data)
    notify(invite ? `Welcome to ${invite.schoolName}!` : isInvite ? 'Welcome to SchoolMule!' : passwordSetText(owner.email), 'success')
    router.replace(landingFor(owner, next || null))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword !== confirmPassword) {
      notify('Passwords do not match.', 'error')
      return
    }

    if (newPassword.length < minLength) {
      notify(`Password must be at least ${minLength} characters.`, 'error')
      return
    }

    setLoading(true)
    try {
      const response = await resetPassword(token, newPassword)
      if (response.data?.token) {
        openSession(response.data)
        return
      }
      if (signedIn) {
        // The link may belong to someone else, so the session here stays as it is.
        notify('Password reset successfully. Use it the next time you sign in.', 'success')
        router.replace(landingFor(user, next || null))
        return
      }
      notify(isInvite ? 'Password set. You can now log in.' : 'Password reset successfully. You can now log in.', 'success')
      router.push(next ? `/login?next=${encodeURIComponent(next)}` : '/login')
    } catch (err) {
      // The link can die while the form is open (15 minutes, or used in
      // another tab); a refused password keeps the form and says why.
      const failure = resetFailure(err)
      if (failure.kind === 'dead_link') setLink({ state: 'dead' })
      else if (failure.kind === 'blocked') setLink({ state: 'blocked', message: failure.message })
      else notify(failure.kind === 'message' ? failure.message : 'Something went wrong. Please try again.', 'error')
    } finally {
      setLoading(false)
    }
  }

  if (strayed) return null

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Navigation Bar */}
      <NavBar />

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 py-12 pt-32">
        <div className="w-full max-w-md">
          {/* Back Link */}
          <Link
            href={signedIn ? home : '/login'}
            className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-900 mb-8 transition-colors"
          >
            <ArrowLeftIcon className="w-4 h-4" />
            <span className="text-sm font-medium">{signedIn ? 'Back to SchoolMule' : 'Back to login'}</span>
          </Link>

          <div className="bg-white rounded-2xl shadow-xl border border-slate-100 p-8">
            {link.state === 'checking' ? (
              // Loading state
              <div className="text-center py-8">
                <div className="w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-6 animate-pulse">
                  <KeyIcon className="w-8 h-8 text-slate-400" />
                </div>
                <p className="text-slate-600">{isInvite ? 'Checking your invite link...' : 'Validating your reset link...'}</p>
              </div>
            ) : link.state === 'blocked' ? (
              // A school that signs students in with Google: no password to set
              <div className="text-center py-4">
                <div className="w-20 h-20 rounded-full bg-cyan-50 flex items-center justify-center mx-auto mb-6">
                  <KeyIcon className="w-10 h-10 text-cyan-600" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900 mb-3">
                  Sign in with Google
                </h2>
                <p className="text-slate-600 mb-6">{link.message}</p>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-accent text-white font-semibold rounded-xl hover:bg-accent-strong transition-all duration-300"
                >
                  Go to sign in
                </Link>
              </div>
            ) : link.state === 'unreachable' ? (
              // The check never got an answer; the link itself may be fine
              <div className="text-center py-4">
                <div className="w-20 h-20 rounded-full bg-amber-50 flex items-center justify-center mx-auto mb-6">
                  <ExclamationTriangleIcon className="w-10 h-10 text-amber-600" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900 mb-3">
                  We couldn&apos;t check your link
                </h2>
                <p className="text-slate-600 mb-6">{link.message}</p>
                <button
                  type="button"
                  onClick={checkLink}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-accent text-white font-semibold rounded-xl hover:bg-accent-strong transition-all duration-300 cursor-pointer"
                >
                  Try again
                </button>
              </div>
            ) : link.state === 'dead' ? (
              // Invalid token state
              <div className="text-center py-4">
                <div className="w-20 h-20 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-6">
                  <ExclamationTriangleIcon className="w-10 h-10 text-red-600" />
                </div>
                <h2 className="text-2xl font-bold text-slate-900 mb-3">
                  Link Expired or Invalid
                </h2>
                <p className="text-slate-600 mb-6">
                  {signedIn
                    ? canOpenSettings
                      ? 'This link has expired or was already used. You can set your password in Settings.'
                      : 'This link has expired or was already used.'
                    : isInvite
                      ? 'This invite link has expired or was replaced by a newer one. Ask your school admin to resend it, or request a password reset link.'
                      : 'This password reset link has expired or is invalid. Please request a new one.'}
                </p>
                {/* /forgot-password is for signed-out visitors. */}
                <Link
                  href={canOpenSettings ? '/settings' : signedIn ? home : '/forgot-password'}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-accent text-white font-semibold rounded-xl hover:bg-accent-strong transition-all duration-300"
                >
                  {canOpenSettings ? 'Go to Settings' : signedIn ? 'Go to your home page' : 'Request New Link'}
                </Link>
              </div>
            ) : (
              // Valid token - show form
              <>
                {invite ? (
                  <div className="text-center mb-8">
                    <SchoolLogo
                      schoolCode={invite.schoolCode}
                      logoUrl={invite.schoolLogoUrl}
                      name={invite.schoolName}
                      size={72}
                      className="mx-auto mb-5"
                    />
                    <h1 className="text-2xl font-bold text-slate-900 mb-2">Join {invite.schoolName}</h1>
                    <p className="text-slate-600">
                      {invite.firstName ? `Hi ${invite.firstName}, you're` : "You're"} invited as {inviteRoleWords(invite.role)}.
                      Set up your account to get started.
                    </p>
                    <p className="mt-2 text-sm text-slate-500 break-all">{invite.email}</p>
                  </div>
                ) : (
                  <>
                    <div className="w-16 h-16 rounded-2xl bg-accent flex items-center justify-center mx-auto mb-6 shadow-lg">
                      <KeyIcon className="w-8 h-8 text-white" />
                    </div>

                    <h1 className="text-2xl font-bold text-slate-900 text-center mb-2">
                      {kind === 'first' ? 'Choose a password' : kind === 'welcome' ? 'Welcome to SchoolMule' : 'Reset your password'}
                    </h1>
                    <p className="text-slate-600 text-center mb-8 break-words">
                      {account ? account.email : kind === 'welcome' ? 'Choose a password to finish setting up your account.' : 'Enter a new secure password for your account.'}
                    </p>
                  </>
                )}

                {invite && (
                  <div className="mb-5">
                    <GoogleSignIn intent="login" dividerLabel="or choose a password" onSignedIn={openSession} />
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                  {/* New Password */}
                  <div>
                    <label htmlFor="password" className="block text-sm font-semibold text-slate-700 mb-2">
                      {kind === 'first' ? 'Password' : 'New Password'}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <LockClosedIcon className="w-5 h-5 text-slate-400" />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        id="password"
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                        required
                        minLength={minLength}
                        autoComplete="new-password"
                        placeholder="••••••••"
                        className="w-full pl-12 pr-12 py-3 text-slate-800 bg-white border-2 border-slate-200 rounded-xl focus:border-cyan-500 focus:ring-0 focus:outline-none transition-colors placeholder:text-slate-400"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(prev => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeIcon className="w-5 h-5" />
                        ) : (
                          <EyeSlashIcon className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Confirm Password */}
                  <div>
                    <label htmlFor="confirmPassword" className="block text-sm font-semibold text-slate-700 mb-2">
                      {kind === 'first' ? 'Confirm Password' : 'Confirm New Password'}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <LockClosedIcon className="w-5 h-5 text-slate-400" />
                      </div>
                      <input
                        type="password"
                        id="confirmPassword"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        required
                        autoComplete="new-password"
                        placeholder="••••••••"
                        className="w-full pl-12 pr-4 py-3 text-slate-800 bg-white border-2 border-slate-200 rounded-xl focus:border-cyan-500 focus:ring-0 focus:outline-none transition-colors placeholder:text-slate-400"
                      />
                    </div>
                    {confirmPassword && newPassword !== confirmPassword && (
                      <p className="text-red-500 text-sm mt-1.5">Passwords do not match</p>
                    )}
                  </div>

                  {/* Password requirements */}
                  <div className="bg-slate-50 rounded-xl p-4">
                    <p className="text-sm font-medium text-slate-700 mb-2">Password requirements:</p>
                    <div className="flex items-center gap-2 text-sm">
                      <CheckIcon className={`w-4 h-4 ${newPassword.length >= minLength ? 'text-emerald-500' : 'text-slate-300'}`} />
                      <span className={newPassword.length >= minLength ? 'text-slate-700' : 'text-slate-400'}>
                        At least {minLength} characters
                      </span>
                    </div>
                    {rule === 'student' && (
                      <p className="mt-1.5 pl-6 text-sm text-slate-500">
                        Not your name, your email address or an easy word like &ldquo;password&rdquo;
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading || newPassword !== confirmPassword}
                    className="w-full py-3.5 px-4 bg-accent text-white font-semibold rounded-xl hover:bg-accent-strong transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {loading ? (
                      <span className="flex items-center justify-center gap-2">
                        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        {invite ? 'Setting up...' : kind === 'reset' ? 'Resetting...' : 'Saving...'}
                      </span>
                    ) : (
                      invite ? 'Set up my account' : kind === 'reset' ? 'Reset Password' : 'Set Password'
                    )}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

export default ResetPasswordPage
