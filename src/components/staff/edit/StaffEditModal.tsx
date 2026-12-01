'use client'

// Edit a staff directory entry. A linked entry shows its account's name,
// email, classes and homeroom (read-only) and asks only for what the office
// keeps: role (blank = automatic), phone, preferred contact and hours.
// Unlink keeps what it showed and makes every field editable. An entry typed
// in by the office can be linked to an account here.

import React, { useEffect, useMemo, useState } from 'react'
import Modal from '@/components/shared/modal'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { getStaffAccounts, updateStaff } from '@/services/staffService'
import type { StaffAccount, StaffPayload } from '@/services/types/staff'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import { accountOptionLabel, linkableAccounts } from '@/lib/staffDirectory'
import StaffFormFields, { StaffFormValues, emptyStaffForm, staffFormPayload, staffFormValuesOf } from '../StaffFormFields'
import { Button, Field, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { LinkSlashIcon, PencilSquareIcon } from '@heroicons/react/24/outline'

interface StaffEditModalProps {
  isOpen: boolean
  onClose: () => void
  staff: StaffPayload
  onUpdated: () => void
}

const StaffEditModal: React.FC<StaffEditModalProps> = ({ isOpen, onClose, staff, onUpdated }) => {
  const user = useUserStore((state) => state.user)
  const showNotification = useNotificationStore((state) => state.showNotification)

  const [formData, setFormData] = useState<StaffFormValues>({ ...emptyStaffForm, school: user.school || '' })
  const [submitting, setSubmitting] = useState(false)
  const [unlinking, setUnlinking] = useState(false)
  // A typed-in entry: the account to link it to on save ('' = stay typed in).
  const [accounts, setAccounts] = useState<StaffAccount[] | null>(null)
  const [linkTo, setLinkTo] = useState('')

  const linked = Boolean(staff.userId)

  useEffect(() => {
    if (staff && isOpen) {
      setFormData(staffFormValuesOf(staff, user.school || ''))
      setLinkTo('')
    }
  }, [staff, isOpen, user.school])

  useEffect(() => {
    if (!isOpen || linked) return
    let alive = true
    getStaffAccounts()
      .then((res) => alive && res.status === 'success' && setAccounts(linkableAccounts(res.data)))
      .catch(() => alive && setAccounts([]))
    return () => {
      alive = false
    }
  }, [isOpen, linked])

  const linkAccount = useMemo(() => accounts?.find((a) => a.userId === linkTo) ?? null, [accounts, linkTo])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const followsAccount = linked || Boolean(linkAccount)
    if (!followsAccount && (!formData.fullName.trim() || !formData.staffRole.trim())) {
      showNotification('Please fill in required fields', 'error')
      return
    }

    setSubmitting(true)
    try {
      const body = staffFormPayload(formData, followsAccount)
      const response = await updateStaff(staff.staffId, linkAccount ? { ...body, userId: linkAccount.userId } : body)
      if (response.status === 'success') {
        showNotification(linkAccount ? 'Linked to their account' : 'Staff member updated', 'success')
        onUpdated()
        onClose()
      } else {
        showNotification(response.message || 'Failed to update staff member', 'error')
      }
    } catch (error) {
      showNotification(error instanceof Error && error.message ? error.message : 'Error updating staff member', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const unlink = async () => {
    setUnlinking(true)
    try {
      const response = await updateStaff(staff.staffId, { school: user.school || '', userId: null })
      if (response.status === 'success') {
        showNotification('Unlinked. The entry keeps what it showed, and you can edit every field.', 'success')
        onUpdated()
        onClose()
      } else {
        showNotification(response.message || 'Failed to unlink', 'error')
      }
    } catch (error) {
      showNotification(error instanceof Error && error.message ? error.message : 'Error unlinking', 'error')
    } finally {
      setUnlinking(false)
    }
  }

  const preview = linked
    ? {
        fullName: staff.fullName,
        email: staff.email ?? null,
        teachingAssignments: Array.isArray(staff.teachingAssignments) ? staff.teachingAssignments : [],
        homeroomGrade: staff.homeroomGrade ?? null,
        autoRole: staff.autoRole || staff.staffRole,
      }
    : linkAccount
      ? {
          fullName: linkAccount.fullName,
          email: linkAccount.email,
          teachingAssignments: linkAccount.teachingAssignments,
          homeroomGrade: linkAccount.homeroomGrade,
          autoRole: linkAccount.staffRole,
        }
      : null

  return (
    <Modal isOpen={isOpen} onClose={onClose} style="w-full max-w-lg">
      <ModalHeader title="Edit staff member" subtitle={staff.fullName} icon={PencilSquareIcon} />

      <form onSubmit={handleSubmit}>
        <ModalBody className="space-y-6">
          {staff.accountInactive && (
            <p className="rounded-xl border border-amber-100 bg-amber-50/70 px-4 py-3 text-sm text-amber-900">
              Their account is archived, so families no longer see this entry. Unlink it to keep it as a typed-in entry, or delete it.
            </p>
          )}
          {!linked && accounts && accounts.length > 0 && (
            <Field
              label="Staff account"
              hint="Link it to their account and their name, email, classes and homeroom stay up to date by themselves."
            >
              <SearchableSelect
                options={accounts.map((a) => ({ value: a.userId, label: accountOptionLabel(a) }))}
                value={linkTo}
                onChange={setLinkTo}
                allLabel="Not linked (typed in)"
                searchPlaceholder="Search by name"
                ariaLabel="Staff account"
              />
            </Field>
          )}
          <StaffFormFields values={formData} onChange={handleInputChange} idPrefix="staff-edit" linked={preview} />
        </ModalBody>

        <ModalFooter>
          {linked && (
            <Button type="button" variant="secondary" onClick={unlink} loading={unlinking} disabled={submitting} className="mr-auto">
              <LinkSlashIcon className="h-4 w-4" aria-hidden="true" />
              Unlink from account
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting || unlinking}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting} disabled={unlinking}>
            {submitting ? 'Saving' : 'Save changes'}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

export default StaffEditModal
