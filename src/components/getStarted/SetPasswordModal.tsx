'use client'

// Get started → Choose a password, for a founder who has none: they joined with
// Google, or with an email code before /start asked for one (2027-01-02). The same save as Settings (components/settings/usePasswordForm).

import { KeyIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import PasswordError from '@/components/settings/PasswordError'
import PasswordField from '@/components/settings/PasswordField'
import { usePasswordForm } from '@/components/settings/usePasswordForm'
import { useUserStore } from '@/store/useUserStore'

function Body({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const email = useUserStore((s) => s.user.email)
  const form = usePasswordForm('set', onSaved)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void form.save()
      }}
    >
      <ModalHeader title="Choose a password" subtitle={`You’ll sign in with ${email ?? 'your email'} and this password.`} icon={KeyIcon} />
      <ModalBody>
        {/* Lets password managers file the new password under the right account. */}
        <input type="email" name="username" autoComplete="username" value={email ?? ''} readOnly hidden />
        <PasswordField
          id="setup-password"
          label="Password"
          value={form.draft.newPassword}
          onChange={(newPassword) => form.change({ newPassword })}
          placeholder="At least 6 characters"
          autoComplete="new-password"
        />
        <PasswordField
          id="setup-password-again"
          label="Confirm password"
          value={form.draft.confirmPassword}
          onChange={(confirmPassword) => form.change({ confirmPassword })}
          placeholder="Type it again"
          autoComplete="new-password"
        />
        <PasswordError {...form} />
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={form.saving}>Set password</Button>
      </ModalFooter>
    </form>
  )
}

export default function SetPasswordModal({ isOpen, onClose, onSaved }: { isOpen: boolean; onClose: () => void; onSaved: () => void }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} closeOnEscape ariaLabel="Choose a password" style="w-full max-w-md">
      <Body onClose={onClose} onSaved={onSaved} />
    </Modal>
  )
}
