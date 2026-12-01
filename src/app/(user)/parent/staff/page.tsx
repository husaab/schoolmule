'use client'

// The parent portal's Staff Directory. A school can keep its directory for
// staff (Admin Panel → Staff Directory → Staff only): the menu leaves it out
// and this page says so, pointing at Messages, instead of listing anyone.

import React, { useEffect } from 'react'
import Link from 'next/link'
import { LockClosedIcon, UserGroupIcon } from '@heroicons/react/24/outline'
import { useUserStore } from '@/store/useUserStore'
import { useStaffDirectoryStore } from '@/store/useStaffDirectoryStore'
import ParentPageShell from '@/components/parent/ParentPageShell'
import StaffList from '@/components/staff/StaffList'

const ParentStaffPage: React.FC = () => {
  const user = useUserStore((s) => s.user)
  const school = user.school
  const visible = useStaffDirectoryStore((s) => (s.school === school ? s.visibleToFamilies : null))
  const load = useStaffDirectoryStore((s) => s.load)

  useEffect(() => {
    if (school) void load(school, true)
  }, [school, load])

  return (
    <ParentPageShell
      title="Staff Directory"
      subtitle="Your school’s staff and how to reach them."
      badge={{ icon: UserGroupIcon, label: 'Staff' }}
    >
      <div className="overflow-hidden rounded-2xl border border-stone-200/70 bg-white shadow-sm">
        {visible === false ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100 text-stone-500" aria-hidden="true">
              <LockClosedIcon className="h-6 w-6" />
            </span>
            <p className="font-semibold text-stone-900">Your school keeps its staff directory for staff</p>
            <p className="max-w-sm text-sm text-stone-500">To reach a teacher, send them a message. They’ll reply in Messages.</p>
            <Link
              href="/parent/messages"
              className="mt-1 rounded-xl bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
            >
              Open Messages
            </Link>
          </div>
        ) : (
          school && visible !== null && <StaffList school={school} showContactInfo showActions tone="amber" />
        )}
      </div>
    </ParentPageShell>
  )
}

export default ParentStaffPage
