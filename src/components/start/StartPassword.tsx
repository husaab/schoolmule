'use client'

import { useState } from 'react'
import { CheckIcon, EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline'
import { SETTINGS_PASSWORD_MIN } from '@/lib/passwordSettings'
import { startPasswordError } from '@/lib/schoolStart'
import { fieldClass, FieldError, labelClass } from './parts'

const ID = 'start-password'

interface Props {
  label: string
  /** One line over the field. */
  lead?: string
  optional?: boolean
  /** The address it goes with, for a password manager. */
  email: string
  value: string
  onChange: (password: string) => void
  error?: string | null
  /** They have just asked for the field. */
  autoFocus?: boolean
}

export const focusPassword = () => document.getElementById(ID)?.focus()

/** The founder's own password. Whoever draws it keeps the value in memory: never in storage, never in an address. */
export default function StartPassword({ label, lead, optional = false, email, value, onChange, error, autoFocus }: Props) {
  const [shown, setShown] = useState(false)
  const willDo = startPasswordError(value, true) === null
  return (
    <div>
      <label htmlFor={ID} className={labelClass}>{label}{optional && <span className="font-medium text-slate-500"> (optional)</span>}</label>
      {lead && <p id={`${ID}-lead`} className="-mt-1 mb-2 text-sm text-slate-600">{lead}</p>}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <div className="relative">
        <input
          id={ID}
          type={shown ? 'text' : 'password'}
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={autoFocus}
          required={!optional}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={[error && `${ID}-error`, lead && `${ID}-lead`, `${ID}-hint`].filter(Boolean).join(' ')}
          className={`${fieldClass(Boolean(error))} pr-14`}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 grid w-13 cursor-pointer place-items-center rounded-r-xl text-slate-500 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        >
          {shown ? <EyeIcon className="h-5 w-5" /> : <EyeSlashIcon className="h-5 w-5" />}
        </button>
      </div>
      <FieldError id={`${ID}-error`}>{error}</FieldError>
      <p id={`${ID}-hint`} className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
        <CheckIcon className={`h-4 w-4 shrink-0 ${willDo ? 'text-emerald-600' : 'text-slate-400'}`} aria-hidden="true" />
        At least {SETTINGS_PASSWORD_MIN} characters
      </p>
    </div>
  )
}
