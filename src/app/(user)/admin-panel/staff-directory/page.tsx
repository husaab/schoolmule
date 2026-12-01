'use client'

// Admin Panel → Staff Directory: who can see it (families and staff, or staff
// only), then the list itself, to sync from staff accounts, add, edit and
// delete. Writes need `users`, the same as the staff API's.

import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import StaffList from '@/components/staff/StaffList'
import StaffDirectoryVisibility from '@/components/staff/StaffDirectoryVisibility'
import { useUserStore } from '@/store/useUserStore'

export default function StaffDirectoryAdminPage() {
  const school = useUserStore((s) => s.user.school)

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-72 pt-20 min-h-screen bg-slate-50">
        <div className="mx-auto max-w-4xl p-6 lg:p-8">
          <AdminBackLink />
          <header className="mb-8">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-900">Staff Directory</h1>
            <p className="mt-2 max-w-[60ch] text-slate-500">
              Who’s who at your school and how to reach them. Entries synced with a staff account keep their classes and homeroom up to date by themselves.
            </p>
          </header>
          {school && <StaffDirectoryVisibility school={school} />}
          <section aria-label="Staff" className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {school && <StaffList school={school} showContactInfo showActions />}
          </section>
        </div>
      </main>
    </>
  )
}
