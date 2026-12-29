// src/components/settings/PasswordCard.tsx
// Settings → password. "Change password" (with the current one) for someone
// who has a password; "Set a password" for someone who joined with Google,
// Apple or an email code, so they can also sign in with their email
// (lib/passwordSettings).
'use client'

import { CheckIcon, KeyIcon } from '@heroicons/react/24/outline'
import { noPasswordText, passwordModeFor } from '@/lib/passwordSettings'
import { useUserStore } from '@/store/useUserStore'
import PasswordError from './PasswordError'
import PasswordField from './PasswordField'
import { usePasswordForm } from './usePasswordForm'

export default function PasswordCard() {
  const user = useUserStore((s) => s.user)
  const mode = passwordModeFor(user.hasPassword)
  const form = usePasswordForm(mode)

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mb-6">
      <div className="flex items-center gap-3 mb-2">
        <KeyIcon className="w-5 h-5 text-slate-400" />
        <h3 className="text-lg font-semibold text-slate-900">{mode === 'set' ? 'Set a password' : 'Change Password'}</h3>
      </div>
      {mode === 'set' ? (
        <p className="text-sm text-slate-500 mb-6 max-w-md">
          {noPasswordText(user.email)}
        </p>
      ) : (
        <div className="mb-4" />
      )}

      <form
        className="space-y-4 max-w-md"
        onSubmit={(e) => {
          e.preventDefault()
          void form.save()
        }}
      >
        {/* Lets password managers file the new password under the right account. */}
        <input type="email" name="username" autoComplete="username" value={user.email ?? ''} readOnly hidden />
        {mode === 'change' && (
          <PasswordField
            id="current-password"
            label="Current Password"
            value={form.draft.oldPassword}
            onChange={(oldPassword) => form.change({ oldPassword })}
            placeholder="Enter current password"
            autoComplete="current-password"
          />
        )}
        <PasswordField
          id="new-password"
          label={mode === 'set' ? 'Password' : 'New Password'}
          value={form.draft.newPassword}
          onChange={(newPassword) => form.change({ newPassword })}
          placeholder={mode === 'set' ? 'At least 6 characters' : 'Enter new password'}
          autoComplete="new-password"
        />
        <PasswordField
          id="confirm-password"
          label={mode === 'set' ? 'Confirm Password' : 'Confirm New Password'}
          value={form.draft.confirmPassword}
          onChange={(confirmPassword) => form.change({ confirmPassword })}
          placeholder="Type it again"
          autoComplete="new-password"
        />

        <PasswordError {...form} />

        <button
          type="submit"
          disabled={form.saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-accent text-white rounded-xl hover:bg-accent-strong transition-all font-medium cursor-pointer mt-2 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <CheckIcon className="w-4 h-4" />
          {form.saving ? 'Saving...' : mode === 'set' ? 'Set Password' : 'Update Password'}
        </button>
      </form>
    </div>
  )
}
