"use client"
import { ReactNode, useState } from 'react'
import { useUserStore } from '@/store/useUserStore'
import Modal from '../shared/modal'
import { Button, ModalBody, ModalFooter } from '../shared/modalKit'
import { useNotificationStore } from '@/store/useNotificationStore'
import { logout } from '@/services/authService'
import { useSchoolYearStore } from '@/store/useSchoolYearStore'
import { useSelectedChildStore } from '@/store/useSelectedChildStore'
import { useImpersonationStore } from '@/store/useImpersonationStore'

interface LogoutModalProps {
  /** Renders the control that opens the confirmation (the account menu's row, the student portal's "Not you? Sign out"). */
  trigger: (open: () => void) => ReactNode
}

const LogoutModal = ({ trigger }: LogoutModalProps) => {
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const user = useUserStore((state) => state.user)
  const clearUser = useUserStore((state) => state.clearUser)
  const showNotification = useNotificationStore((state) => state.showNotification)

  const openModal = () => setIsModalOpen(true)
  const closeModal = () => setIsModalOpen(false)

  const handleLogout = async () => {
    setIsLoading(true)
    try {
      await logout()
      clearUser()
      useSchoolYearStore.getState().clearYears()
      useSelectedChildStore.getState().clearChildren()
      // Logging out mid-preview ends both sessions: the parked admin token
      // must not outlive the sign-out.
      useImpersonationStore.getState().clearSession()
      // A full page load, not router.push: clearing the user re-runs
      // AuthGuard, whose signed-out redirect to "/" would otherwise win the
      // race. Every role (and the next student on a shared device) should
      // land on the sign-in page. The spinner stays until the page unloads.
      window.location.assign('/login')
    } catch (error) {
      console.error('Logout failed:', error)
      showNotification('Couldn’t sign you out. Please try again.', 'error')
      setIsLoading(false)
    }
  }

  return (
    <>
      {trigger(openModal)}

      <Modal isOpen={isModalOpen} onClose={closeModal} size="sm" hideClose ariaLabel="Sign out">
        <ModalBody>
          <h2 className="font-display text-xl font-semibold text-slate-900">Sign out?</h2>
          <p className="mt-1.5 text-sm text-slate-600">You’ll need to sign in again to get back to your account.</p>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={closeModal} disabled={isLoading}>Cancel</Button>
          <Button onClick={handleLogout} disabled={isLoading}>{isLoading ? 'Signing out…' : 'Sign out'}</Button>
        </ModalFooter>
      </Modal>
    </>
  )
}

export default LogoutModal
