'use client'
// The sign-in page after the right password, when a code is needed too.

import { useState } from 'react'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { REMEMBER_HINT, rememberLabel, signInHeading } from '@/lib/twoStep'
import { resendSignInCode, signInWithCode } from '@/services/authService'
import type { LoginResponse } from '@/services/types/auth'
import type { SignInQuestion } from '@/services/types/twoStep'
import CodeEntry from './CodeEntry'

interface Props {
  question: SignInQuestion
  onSignedIn: (data: LoginResponse['data']) => void
  onBack: () => void
}

export default function SignInCode({ question, onSignedIn, onBack }: Props) {
  const [remember, setRemember] = useState(false)
  return (
    <div>
      <button type="button" onClick={onBack} className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700">
        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
        Back to sign in
      </button>
      <CodeEntry
        question={question}
        heading={(asking) => <h2 className="text-2xl font-bold text-slate-900 lg:text-3xl">{signInHeading(question.method, asking)}</h2>}
        submitLabel="Sign in"
        onCode={async (code) => onSignedIn((await signInWithCode({ ticket: question.ticket, code, remember })).data)}
        onResend={resendSignInCode}
        onStartAgain={onBack}
        startAgainLabel="Back to sign in"
      >
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-0.5 h-5 w-5 cursor-pointer rounded border-slate-300 accent-accent" />
          <span className="text-sm">
            <span className="font-medium text-slate-900">{rememberLabel(question.rememberDays)}</span>
            <span className="block text-slate-500">{REMEMBER_HINT}</span>
          </span>
        </label>
      </CodeEntry>
    </div>
  )
}
