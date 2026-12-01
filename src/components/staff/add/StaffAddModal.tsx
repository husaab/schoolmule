'use client'

// Add a staff directory entry: from a teacher or admin account (the entry then
// follows it: name, email, classes and homeroom stay up to date), or typed in
// for someone without an account. Picking an account the office already
// typed in (same email) links that entry rather than adding a second one.

import React, { useEffect, useMemo, useState } from 'react'
import Modal from '@/components/shared/modal'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { createStaff, getStaffAccounts, updateStaff } from '@/services/staffService'
import type { StaffAccount } from '@/services/types/staff'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { accountOptionLabel, linkableAccounts } from '@/lib/staffDirectory'
import StaffFormFields, { StaffFormValues, emptyStaffForm, staffFormPayload } from '../StaffFormFields'
import { Button, Field, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { UserPlusIcon } from '@heroicons/react/24/outline'

type Mode = 'account' | 'manual'

interface StaffAddModalProps {
  isOpen: boolean
  onClose: () => void
  onAdded: () => void
}

const StaffAddModal: React.FC<StaffAddModalProps> = ({ isOpen, onClose, onAdded }) => {
  const user = useUserStore((state) => state.user)
  const showNotification = useNotificationStore((state) => state.showNotification)

  // Form state is the FORM's shape (comma-separated assignments as text), not
  // the API payload shape: see StaffFormFields.
  const [formData, setFormData] = useState<StaffFormValues>({ ...emptyStaffForm, school: user.school || '' })
  const [submitting, setSubmitting] = useState(false)
  const [mode, setMode] = useState<Mode>('account')
  const [accounts, setAccounts] = useState<StaffAccount[] | null>(null)
  const [accountsFailed, setAccountsFailed] = useState(false)
  const [userId, setUserId] = useState('')

  useEffect(() => {
    if (!isOpen) return
    let alive = true
    getStaffAccounts()
      .then((res) => {
        if (!alive) return
        if (res.status !== 'success') throw new Error(res.message)
        const pickable = linkableAccounts(res.data)
        setAccounts(pickable)
        // Everyone already has an entry: go straight to typing one in.
        if (pickable.length === 0) setMode('manual')
      })
      .catch(() => {
        if (!alive) return
        setAccountsFailed(true)
        setMode('manual')
      })
    return () => {
      alive = false
    }
  }, [isOpen])

  const account = useMemo(() => accounts?.find((a) => a.userId === userId) ?? null, [accounts, userId])
  const options = useMemo(() => (accounts ?? []).map((a) => ({ value: a.userId, label: accountOptionLabel(a) })), [accounts])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (mode === 'account' && !account) {
      showNotification('Choose a staff account', 'error')
      return
    }
    if (mode === 'manual' && (!formData.fullName.trim() || !formData.staffRole.trim())) {
      showNotification('Please fill in required fields', 'error')
      return
    }

    setSubmitting(true)
    try {
      let response
      if (mode === 'account' && account) {
        const body = staffFormPayload(formData, true)
        if (account.emailStaffId) {
          // Already typed in with this email: link that entry, keeping its
          // phone and hours unless something new was entered here.
          const filled = Object.fromEntries(Object.entries(body).filter(([k, v]) => k === 'school' || v !== ''))
          response = await updateStaff(account.emailStaffId, { ...filled, school: body.school, userId: account.userId })
        } else {
          response = await createStaff({ ...body, userId: account.userId })
        }
      } else {
        response = await createStaff(staffFormPayload(formData, false))
      }

      if (response.status === 'success') {
        showNotification(account?.emailStaffId && mode === 'account' ? 'Linked to their account' : 'Staff member added', 'success')
        onAdded()
        onClose()
        setFormData({ ...emptyStaffForm, school: user.school || '' })
        setUserId('')
      } else {
        showNotification(response.message || 'Failed to add staff member', 'error')
      }
    } catch (error) {
      showNotification(error instanceof Error && error.message ? error.message : 'Error adding staff member', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const tab = (value: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === value}
      onClick={() => setMode(value)}
      className={`flex-1 cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
        mode === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
      }`}
    >
      {label}
    </button>
  )

  return (
    <Modal isOpen={isOpen} onClose={onClose} style="w-full max-w-lg">
      <ModalHeader title="Add staff member" subtitle="They appear in the school directory right away." icon={UserPlusIcon} />

      <form onSubmit={handleSubmit}>
        <ModalBody className="space-y-6">
          {!accountsFailed && (accounts === null || accounts.length > 0) && (
            <div role="tablist" aria-label="Add from" className="flex gap-1 rounded-xl bg-slate-100 p-1">
              {tab('account', 'From a staff account')}
              {tab('manual', 'Without an account')}
            </div>
          )}

          {mode === 'account' ? (
            <>
              <Field label="Staff account" required>
                <SearchableSelect
                  options={options}
                  value={userId}
                  onChange={setUserId}
                  placeholder={accounts === null ? 'Loading accounts…' : 'Choose a teacher or admin'}
                  searchPlaceholder="Search by name"
                  ariaLabel="Staff account"
                  disabled={accounts === null}
                />
              </Field>
              {account?.emailStaffId && (
                <p className="rounded-xl border border-amber-100 bg-amber-50/70 px-4 py-3 text-sm text-amber-900">
                  They’re already in the directory, typed in with this email. Adding links that entry to their account; its phone and hours stay unless you fill them in below.
                </p>
              )}
              {account && (
                <StaffFormFields
                  values={formData}
                  onChange={handleInputChange}
                  idPrefix="staff-add"
                  linked={{
                    fullName: account.fullName,
                    email: account.email,
                    teachingAssignments: account.teachingAssignments,
                    homeroomGrade: account.homeroomGrade,
                    autoRole: account.staffRole,
                  }}
                />
              )}
            </>
          ) : (
            <StaffFormFields values={formData} onChange={handleInputChange} idPrefix="staff-add" />
          )}
        </ModalBody>

        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting} disabled={mode === 'account' && !account}>
            {submitting ? 'Adding' : account?.emailStaffId && mode === 'account' ? 'Link to their account' : 'Add staff member'}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

export default StaffAddModal
