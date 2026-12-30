// src/components/studentPortal/StudentTopBar.tsx
// The bar on top of every student page: the page title, "Not you? Sign
// out" so a student on a shared classroom device can always leave someone
// else's session, and "Delete account" (students have no Settings page).
'use client'

import { useState, type ReactNode } from 'react'
import LogoutModal from '@/components/logout/logoutModal'
import DeleteUserModal from '@/components/user/delete/DeleteUserModal'
import HelpMenu from '@/components/tours/HelpMenu'

export default function StudentTopBar({ title, actions }: { title?: ReactNode; actions?: ReactNode }) {
  const [deleteOpen, setDeleteOpen] = useState(false)
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 page-band px-4 md:h-16 md:px-8">
      <h1 className="min-w-0 truncate font-display text-xl font-semibold text-slate-900 md:text-2xl">{title}</h1>
      <div className="flex shrink-0 items-center gap-4">
        {actions}
        {/* Tours only: students have no Help and contact page. */}
        <HelpMenu supportLink={false} />
        <p className="text-sm text-slate-500">
          Not you?{' '}
          <LogoutModal
            trigger={(open) => (
              <button
                type="button"
                onClick={open}
                className="cursor-pointer font-semibold text-indigo-700 underline-offset-2 hover:text-indigo-800 hover:underline"
              >
                Sign out
              </button>
            )}
          />
          <span aria-hidden="true"> · </span>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="cursor-pointer text-slate-500 underline-offset-2 hover:text-rose-700 hover:underline"
          >
            Delete account
          </button>
        </p>
      </div>
      <DeleteUserModal isOpen={deleteOpen} onClose={() => setDeleteOpen(false)} onDeleted={() => {}} />
    </header>
  )
}
