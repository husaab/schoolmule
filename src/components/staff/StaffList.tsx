'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { getStaffAccounts, getStaffBySchool } from '@/services/staffService'
import { StaffPayload } from '@/services/types/staff'
import { PhoneIcon, EnvelopeIcon, ClockIcon, EyeIcon, PencilIcon, TrashIcon, PlusIcon, ArrowPathIcon } from '@heroicons/react/24/outline'
import { homeroomLabel, unsyncedTeacherCount } from '@/lib/staffDirectory'
import StaffSyncModal from './sync/StaffSyncModal'
import { useUserStore } from '@/store/useUserStore'
import { can } from '@/lib/permissions'
import Spinner from '@/components/Spinner'
import StaffViewModal from './view/StaffViewModal'
import StaffAddModal from './add/StaffAddModal'
import StaffEditModal from './edit/StaffEditModal'
import StaffDeleteModal from './delete/StaffDeleteModal'

interface StaffListProps {
  school: string
  showContactInfo?: boolean
  className?: string
  showActions?: boolean
}

const StaffList: React.FC<StaffListProps> = ({ 
  school, 
  showContactInfo = true, 
  className = '',
  showActions = true
}) => {
  const user = useUserStore(state => state.user)
  const [staff, setStaff] = useState<StaffPayload[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Modal states
  const [viewModalOpen, setViewModalOpen] = useState<StaffPayload | null>(null)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState<StaffPayload | null>(null)
  const [deleteModalOpen, setDeleteModalOpen] = useState<StaffPayload | null>(null)
  const [syncOpen, setSyncOpen] = useState(false)
  // Teachers with an account but no entry yet: the nudge above the list.
  const [unsynced, setUnsynced] = useState(0)

  // Staff-directory writes belong to whoever manages accounts (`users`);
  // everyone else reads it. The API enforces the same.
  const canManage = can(user, 'users')
  const canEdit = canManage
  const canDelete = canManage

  const loadStaff = useCallback(async () => {
      if (!school) return
      
      setLoading(true)
      setError(null)
      
      try {
        const response = await getStaffBySchool(school)
        if (response.status === 'success') {
          setStaff(response.data)
        } else {
          setError(response.message || 'Failed to load staff')
        }
      } catch (err) {
        console.error('Error loading staff:', err)
        setError('Error loading staff')
      } finally {
        setLoading(false)
      }
      // Only the people who manage the directory are nudged; a failure just hides the nudge.
      if (showActions && canManage) {
        getStaffAccounts()
          .then((res) => setUnsynced(res.status === 'success' ? unsyncedTeacherCount(res.data) : 0))
          .catch(() => setUnsynced(0))
      }
    }, [school, showActions, canManage])

  useEffect(() => {
    loadStaff()
  }, [school, loadStaff])

  const reloadStaff = () => {
    loadStaff()
  }

  // Sync adds teachers from their accounts; Add is for one person, with or without an account.
  const toolbar = showActions && canEdit && (
    <div className="mb-6 space-y-3">
      {unsynced > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-100 bg-cyan-50/60 px-4 py-3">
          <p className="text-sm text-cyan-900">
            {unsynced === 1 ? '1 teacher with an account isn’t' : `${unsynced} teachers with accounts aren’t`} in the directory yet.
          </p>
          <button
            type="button"
            onClick={() => setSyncOpen(true)}
            className="cursor-pointer text-sm font-semibold text-cyan-700 hover:text-cyan-800"
          >
            Review and add
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSyncOpen(true)}
          className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors cursor-pointer"
        >
          <ArrowPathIcon className="h-5 w-5 mr-2" />
          Sync with staff accounts
        </button>
        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex items-center px-4 py-2 border border-slate-200 bg-white text-slate-700 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          Add Staff Member
        </button>
      </div>
    </div>
  )

  if (loading) {
    return (
      <div className={`flex items-center justify-center p-8 ${className}`}>
        <Spinner />
      </div>
    )
  }

  if (error) {
    return (
      <div className={`text-center text-red-600 p-4 ${className}`}>
        {error}
      </div>
    )
  }

  if (staff.length === 0) {
    return (
      <div className={`${className}`}>
        {toolbar}

        <div className="text-center text-gray-500 p-8">
          <div className="w-16 h-16 mx-auto mb-4 bg-gray-100 rounded-full flex items-center justify-center">
            👥
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No Staff Listed</h3>
          <p className="text-sm text-gray-500 mb-4">
            {showActions && canEdit
              ? 'Sync with staff accounts to add your teachers in one go.'
              : 'No staff members have been added yet.'}
          </p>
        </div>

        {/* Modals for empty state */}
        {addModalOpen && (
          <StaffAddModal
            isOpen={addModalOpen}
            onClose={() => setAddModalOpen(false)}
            onAdded={reloadStaff}
          />
        )}
        {syncOpen && <StaffSyncModal isOpen={syncOpen} onClose={() => setSyncOpen(false)} onSynced={reloadStaff} />}
      </div>
    )
  }

  return (
    <div className={`${className}`}>
      {toolbar}

      <div className="space-y-4 max-h-[800px] overflow-y-auto">
        {staff.map((member) => (
          <div 
            key={member.staffId} 
            className="bg-white rounded-lg shadow border p-4 hover:shadow-md transition-shadow"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between">
              <div className="flex-1">
              <h3 className="text-lg font-semibold text-gray-900 mb-1 flex flex-wrap items-center gap-2">
                {member.fullName}
                {/* Only the office sees how an entry is kept up to date. */}
                {showActions && canEdit && member.userId && (
                  member.accountInactive ? (
                    <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                      Account archived · hidden from families
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 rounded-md bg-cyan-50 px-1.5 py-0.5 text-[11px] font-medium text-cyan-700 ring-1 ring-inset ring-cyan-200"
                      title="Name, email, classes and homeroom come from their account"
                    >
                      <ArrowPathIcon className="h-3 w-3" aria-hidden="true" />
                      Synced
                    </span>
                  )
                )}
              </h3>
              <p className="text-sm text-gray-600 mb-2">
                {member.staffRole}
              </p>
              
              {member.homeroomGrade && (
                <p className="text-sm text-blue-600 mb-2">
                  Homeroom: {homeroomLabel(member.homeroomGrade)}
                </p>
              )}
              
              {member.teachingAssignments && (
                <div className="mb-3">
                  <p className="text-xs text-gray-500 mb-1">Teaching Assignments:</p>
                  <div className="text-sm text-gray-700">
                    {Array.isArray(member.teachingAssignments) 
                      ? member.teachingAssignments.join(', ')
                      : JSON.stringify(member.teachingAssignments)
                    }
                  </div>
                </div>
              )}
            </div>
            
            {showContactInfo && (
              <div className="mt-3 sm:mt-0 sm:ml-4 space-y-2 min-w-0 sm:max-w-xs">
                {member.email && (
                  <div className="flex items-center text-sm text-gray-600">
                    <EnvelopeIcon className="h-4 w-4 mr-2 flex-shrink-0" />
                    <a 
                      href={`mailto:${member.email}`}
                      className="text-blue-600 hover:text-blue-800 truncate"
                    >
                      {member.email}
                    </a>
                  </div>
                )}
                
                {member.phone && (
                  <div className="flex items-center text-sm text-gray-600">
                    <PhoneIcon className="h-4 w-4 mr-2 flex-shrink-0" />
                    <a 
                      href={`tel:${member.phone}`}
                      className="text-blue-600 hover:text-blue-800"
                    >
                      {member.phone}
                    </a>
                  </div>
                )}
                
                {member.preferredContact && (
                  <div className="text-xs text-gray-500">
                    Preferred: {member.preferredContact}
                  </div>
                )}
                
                {(member.phoneContactHours || member.emailContactHours) && (
                  <div className="text-xs text-gray-500 space-y-1">
                    {member.phoneContactHours && (
                      <div className="flex items-center">
                        <ClockIcon className="h-3 w-3 mr-1" />
                        Phone: {member.phoneContactHours}
                      </div>
                    )}
                    {member.emailContactHours && (
                      <div className="flex items-center">
                        <ClockIcon className="h-3 w-3 mr-1" />
                        Email: {member.emailContactHours}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons */}
            {showActions && (
              <div className="mt-3 sm:mt-0 sm:ml-4 flex flex-col sm:flex-row gap-2">
                <button
                  onClick={() => setViewModalOpen(member)}
                  className="inline-flex items-center px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition-colors text-sm cursor-pointer"
                  title="View Details"
                >
                  <EyeIcon className="h-4 w-4 mr-1" />
                  View
                </button>
                
                {canEdit && (
                  <button
                    onClick={() => setEditModalOpen(member)}
                    className="inline-flex items-center px-3 py-1 bg-green-100 text-green-700 rounded hover:bg-green-200 transition-colors text-sm cursor-pointer"
                    title="Edit Staff Member"
                  >
                    <PencilIcon className="h-4 w-4 mr-1" />
                    Edit
                  </button>
                )}
                
                {canDelete && (
                  <button
                    onClick={() => setDeleteModalOpen(member)}
                    className="inline-flex items-center px-3 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 transition-colors text-sm cursor-pointer"
                    title="Delete Staff Member"
                  >
                    <TrashIcon className="h-4 w-4 mr-1" />
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        ))}
      </div>

      {/* Modals */}
      {viewModalOpen && (
        <StaffViewModal
          isOpen={!!viewModalOpen}
          onClose={() => setViewModalOpen(null)}
          staff={viewModalOpen}
        />
      )}

      {addModalOpen && (
        <StaffAddModal
          isOpen={addModalOpen}
          onClose={() => setAddModalOpen(false)}
          onAdded={reloadStaff}
        />
      )}

      {editModalOpen && (
        <StaffEditModal
          isOpen={!!editModalOpen}
          onClose={() => setEditModalOpen(null)}
          staff={editModalOpen}
          onUpdated={reloadStaff}
        />
      )}

      {syncOpen && <StaffSyncModal isOpen={syncOpen} onClose={() => setSyncOpen(false)} onSynced={reloadStaff} />}

      {deleteModalOpen && (
        <StaffDeleteModal
          isOpen={!!deleteModalOpen}
          onClose={() => setDeleteModalOpen(null)}
          staff={deleteModalOpen}
          onDeleted={reloadStaff}
        />
      )}
    </div>
  )
}

export default StaffList