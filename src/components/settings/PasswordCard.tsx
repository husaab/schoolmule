// src/components/settings/PasswordCard.tsx
// Settings → password. "Change password" (with the current one) for someone
// who has a password; "Set a password" for someone who joined with Google or
// Apple, so they can also sign in with their email (lib/passwordSettings).
'use client'

import { useState } from 'react'
import { CheckIcon, EyeIcon, EyeSlashIcon, KeyIcon } from '@heroicons/react/24/outline'
import { updatePassword } from '@/services/userService'
import { passwordDraftError, passwordModeFor, passwordSaveFailure } from '@/lib/passwordSettings'
import { useUserStore } from '@/store/useUserStore'
import { useNotificationStore } from '@/store/useNotificationStore'

const fieldClass =
  'w-full border border-slate-200 rounded-xl px-4 py-2.5 pr-12 text-sm focus:ring-2 focus:ring-cyan-500 focus:border-transparent text-slate-900 bg-slate-50'

function PasswordField({ id, label, value, onChange, placeholder, autoComplete }: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  placeholder: string
  autoComplete: string
}) {
  const [shown, setShown] = useState(false)
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-2">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={fieldClass}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          {shown ? <EyeIcon className="w-5 h-5" /> : <EyeSlashIcon className="w-5 h-5" />}
        </button>
      </div>
    </div>
  )
}

export default function PasswordCard() {
  const user = useUserStore((s) => s.user)
  const setUser = useUserStore((s) => s.setUser)
  const showNotification = useNotificationStore((s) => s.showNotification)
  const mode = passwordModeFor(user.hasPassword)

  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    const problem = passwordDraftError(mode, { oldPassword, newPassword, confirmPassword })
    if (problem) {
      setError(problem)
      return
    }
    if (!user.id) return
    setSaving(true)
    setError(null)
    try {
      await updatePassword(String(user.id), mode === 'change' ? { oldPassword, newPassword } : { newPassword })
      setUser({ ...useUserStore.getState().user, hasPassword: true })
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
      showNotification(
        mode === 'set' ? `Password set. You can now sign in with ${user.email ?? 'your email'} and this password.` : 'Password changed',
        'success',
      )
    } catch (err) {
      setError(passwordSaveFailure(err).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-6">
      <div className="flex items-center gap-3 mb-2">
        <KeyIcon className="w-5 h-5 text-slate-400" />
        <h3 className="text-lg font-semibold text-slate-900">{mode === 'set' ? 'Set a password' : 'Change Password'}</h3>
      </div>
      {mode === 'set' ? (
        <p className="text-sm text-slate-500 mb-6 max-w-md">
          You sign in with Google or Apple. Add a password to also sign in with {user.email ?? 'your email'}.
        </p>
      ) : (
        <div className="mb-4" />
      )}

      <form
        className="space-y-4 max-w-md"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        {/* Lets password managers file the new password under the right account. */}
        <input type="email" name="username" autoComplete="username" value={user.email ?? ''} readOnly hidden />
        {mode === 'change' && (
          <PasswordField
            id="current-password"
            label="Current Password"
            value={oldPassword}
            onChange={setOldPassword}
            placeholder="Enter current password"
            autoComplete="current-password"
          />
        )}
        <PasswordField
          id="new-password"
          label={mode === 'set' ? 'Password' : 'New Password'}
          value={newPassword}
          onChange={setNewPassword}
          placeholder={mode === 'set' ? 'At least 6 characters' : 'Enter new password'}
          autoComplete="new-password"
        />
        <PasswordField
          id="confirm-password"
          label={mode === 'set' ? 'Confirm Password' : 'Confirm New Password'}
          value={confirmPassword}
          onChange={setConfirmPassword}
          placeholder="Type it again"
          autoComplete="new-password"
        />

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-teal-500 text-white rounded-xl hover:from-cyan-600 hover:to-teal-600 transition-all font-medium cursor-pointer mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <CheckIcon className="w-4 h-4" />
          {saving ? 'Saving...' : mode === 'set' ? 'Set Password' : 'Update Password'}
        </button>
      </form>
    </div>
  )
}
