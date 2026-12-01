'use client'

// The staff directory as a roster: one row per person (picture, name, role,
// homeroom, what they teach) with how to reach them beside it. The same list
// is the Admin Panel page, the dashboard's folded card (`compact`: stacked,
// for a narrow column) and the parent portal's page (`tone="amber"`).
//
// Writes belong to whoever manages accounts (`users`); everyone else reads.
// The API enforces the same. For them: Sync with staff accounts, Add, a
// nudge about teachers not listed yet, a Synced tag on entries that follow
// an account, and Edit and Delete on each row.

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { getStaffAccounts, getStaffBySchool } from '@/services/staffService'
import type { StaffPayload } from '@/services/types/staff'
import {
  ArrowPathIcon,
  ClockIcon,
  EnvelopeIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PhoneIcon,
  PlusIcon,
  TrashIcon,
  UsersIcon,
} from '@heroicons/react/24/outline'
import { useUserStore } from '@/store/useUserStore'
import { can } from '@/lib/permissions'
import { directoryCountLine, homeroomLabel, searchStaff, unsyncedTeacherCount } from '@/lib/staffDirectory'
import Spinner from '@/components/Spinner'
import Avatar from '@/components/avatar/Avatar'
import { Button } from '@/components/shared/modalKit'
import StaffViewModal from './view/StaffViewModal'
import StaffAddModal from './add/StaffAddModal'
import StaffEditModal from './edit/StaffEditModal'
import StaffDeleteModal from './delete/StaffDeleteModal'
import StaffSyncModal from './sync/StaffSyncModal'

/** The accent: the admin's cyan, or the parent portal's amber. */
type Tone = 'cyan' | 'amber'

const TONES: Record<Tone, { link: string; ring: string; nameHover: string }> = {
  cyan: { link: 'text-cyan-700 hover:text-cyan-900', ring: 'focus-visible:ring-cyan-500', nameHover: 'hover:text-cyan-800' },
  amber: { link: 'text-amber-800 hover:text-amber-950', ring: 'focus-visible:ring-amber-500', nameHover: 'hover:text-amber-900' },
}

interface StaffListProps {
  school: string
  showContactInfo?: boolean
  className?: string
  showActions?: boolean
  /** Stacked rows, for a narrow column (the dashboard's rail). */
  compact?: boolean
  tone?: Tone
}

const StaffList: React.FC<StaffListProps> = ({
  school,
  showContactInfo = true,
  className = '',
  showActions = true,
  compact = false,
  tone = 'cyan',
}) => {
  const user = useUserStore((state) => state.user)
  const t = TONES[tone]
  const [staff, setStaff] = useState<StaffPayload[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const [viewing, setViewing] = useState<StaffPayload | null>(null)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<StaffPayload | null>(null)
  const [deleting, setDeleting] = useState<StaffPayload | null>(null)
  const [syncing, setSyncing] = useState(false)
  // Teachers with an account but no entry yet: the nudge above the list.
  const [unsynced, setUnsynced] = useState(0)

  const canManage = showActions && can(user, 'users')

  const loadStaff = useCallback(async () => {
    if (!school) return
    setLoading(true)
    setError(null)
    try {
      const response = await getStaffBySchool(school)
      if (response.status === 'success') setStaff(response.data)
      else setError(response.message || 'Couldn’t load the staff directory')
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Couldn’t load the staff directory')
    } finally {
      setLoading(false)
    }
    // A failure only hides the nudge.
    if (canManage) {
      getStaffAccounts()
        .then((res) => setUnsynced(res.status === 'success' ? unsyncedTeacherCount(res.data) : 0))
        .catch(() => setUnsynced(0))
    }
  }, [school, canManage])

  useEffect(() => {
    void loadStaff()
  }, [loadStaff])

  const shown = useMemo(() => searchStaff(staff, query), [staff, query])
  const searchable = staff.length > 6

  if (loading && staff.length === 0) {
    return (
      <div className={`flex items-center justify-center p-10 ${className}`}>
        <Spinner />
      </div>
    )
  }

  if (error) {
    return <p className={`px-5 py-8 text-center text-sm text-slate-600 ${className}`}>{error}</p>
  }

  const toolbar = (canManage || searchable) && (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? 'px-0 pb-4' : 'border-b border-slate-100 px-5 py-4'}`}>
      {searchable && (
        <label className="relative min-w-[12rem] flex-1">
          <span className="sr-only">Search the staff directory</span>
          <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, role or subject"
            className={`h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus-visible:ring-2 ${t.ring}`}
          />
        </label>
      )}
      {canManage && (
        <div className={`flex w-full flex-col gap-2 ${compact ? '' : `sm:w-auto sm:flex-row ${searchable ? '' : 'sm:ml-auto'}`}`}>
          <Button type="button" variant="secondary" onClick={() => setAdding(true)} className="h-10 whitespace-nowrap">
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            Add staff member
          </Button>
          <Button type="button" variant="primary" onClick={() => setSyncing(true)} className="h-10 whitespace-nowrap">
            <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
            Sync with staff accounts
          </Button>
        </div>
      )}
      {canManage && unsynced > 0 && (
        <p className="flex w-full flex-wrap items-center gap-x-2 text-sm text-slate-600">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" aria-hidden="true" />
          {unsynced === 1 ? '1 teacher with an account isn’t listed yet.' : `${unsynced} teachers with accounts aren’t listed yet.`}
          <button type="button" onClick={() => setSyncing(true)} className="cursor-pointer font-semibold text-cyan-700 hover:text-cyan-900">
            Review and add
          </button>
        </p>
      )}
    </div>
  )

  const row = (member: StaffPayload) => {
    const homeroom = homeroomLabel(member.homeroomGrade)
    const teaches = Array.isArray(member.teachingAssignments)
      ? member.teachingAssignments
      : member.teachingAssignments
        ? [String(member.teachingAssignments)]
        : []
    const hours = [
      member.phoneContactHours && `Phone ${member.phoneContactHours}`,
      member.emailContactHours && `Email ${member.emailContactHours}`,
    ].filter(Boolean) as string[]

    return (
      <li
        key={member.staffId}
        // Narrow: picture, who they are and the actions on the first row, contact under them.
        // Wide: picture, who they are, contact, actions side by side.
        className={`grid gap-x-4 gap-y-3 py-4 ${compact ? 'grid-cols-[auto_minmax(0,1fr)_auto]' : 'grid-cols-[auto_minmax(0,1fr)_auto] px-5 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,15rem)_auto]'} ${
          member.accountInactive ? 'opacity-60' : ''
        }`}
      >
        <Avatar name={member.fullName} avatar={member.avatar ?? null} photoUrl={member.photoUrl} size={compact ? 36 : 44} />

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              onClick={() => setViewing(member)}
              className={`cursor-pointer truncate text-left font-semibold text-slate-900 ${t.nameHover} rounded focus-visible:outline-none focus-visible:ring-2 ${t.ring}`}
            >
              {member.fullName}
            </button>
            {canManage && member.userId && (
              member.accountInactive ? (
                <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                  Account archived, hidden from families
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 rounded-md bg-cyan-50 px-1.5 py-0.5 text-xs font-medium text-cyan-800 ring-1 ring-inset ring-cyan-200"
                  title="Name, email, classes and homeroom come from their account"
                >
                  <ArrowPathIcon className="h-3 w-3" aria-hidden="true" />
                  Synced
                </span>
              )
            )}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
            {member.staffRole}
            {homeroom && (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-600">Homeroom {homeroom}</span>
            )}
          </p>
          {teaches.length > 0 && (
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-500">{teaches.join(', ')}</p>
          )}
        </div>

        {showContactInfo && (member.email || member.phone || hours.length > 0) && (
          <div className={`min-w-0 space-y-1 text-sm ${compact ? 'col-span-2 col-start-2' : 'col-span-2 col-start-2 md:col-span-1 md:col-start-3 md:row-start-1'}`}>
            {member.email && (
              <a href={`mailto:${member.email}`} className={`flex items-center gap-2 truncate ${t.link}`}>
                <EnvelopeIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate">{member.email}</span>
              </a>
            )}
            {member.phone && (
              <a href={`tel:${member.phone.replace(/[^\d+]/g, '')}`} className={`flex items-center gap-2 ${t.link}`}>
                <PhoneIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                {member.phone}
              </a>
            )}
            {hours.map((h) => (
              <p key={h} className="flex items-start gap-2 text-xs text-slate-500">
                <ClockIcon className="mt-px h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                {h}
              </p>
            ))}
            {member.preferredContact && <p className="pl-6 text-xs text-slate-500">Prefers {member.preferredContact.toLowerCase()}</p>}
          </div>
        )}

        {canManage && (
          <div className={`-mr-2 -mt-1 flex items-start gap-0.5 ${compact ? 'col-start-3 row-start-1' : 'col-start-3 row-start-1 md:col-start-4 md:justify-end'}`}>
            <button
              type="button"
              onClick={() => setEditing(member)}
              aria-label={`Edit ${member.fullName}`}
              title="Edit"
              className={`cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 ${t.ring}`}
            >
              <PencilSquareIcon className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setDeleting(member)}
              aria-label={`Delete ${member.fullName}`}
              title="Delete"
              className="cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <TrashIcon className="h-5 w-5" />
            </button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className={className}>
      {toolbar}

      {staff.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500" aria-hidden="true">
            <UsersIcon className="h-6 w-6" />
          </span>
          <p className="font-semibold text-slate-900">No one is in the directory yet</p>
          <p className="max-w-sm text-sm text-slate-500">
            {canManage
              ? 'Sync with staff accounts to add your teachers in one go, with their classes and homerooms filled in.'
              : 'Your school hasn’t added its staff yet.'}
          </p>
        </div>
      ) : shown.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-slate-500">No one matches “{query.trim()}”.</p>
      ) : (
        <ul className="divide-y divide-slate-100">{shown.map(row)}</ul>
      )}

      {canManage && staff.length > 0 && !compact && (
        <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">{directoryCountLine(staff)}</p>
      )}

      {viewing && <StaffViewModal isOpen={!!viewing} onClose={() => setViewing(null)} staff={viewing} />}
      {adding && <StaffAddModal isOpen={adding} onClose={() => setAdding(false)} onAdded={loadStaff} />}
      {editing && <StaffEditModal isOpen={!!editing} onClose={() => setEditing(null)} staff={editing} onUpdated={loadStaff} />}
      {deleting && <StaffDeleteModal isOpen={!!deleting} onClose={() => setDeleting(null)} staff={deleting} onDeleted={loadStaff} />}
      {syncing && <StaffSyncModal isOpen={syncing} onClose={() => setSyncing(false)} onSynced={loadStaff} />}
    </div>
  )
}

export default StaffList
