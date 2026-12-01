'use client'

// Admin Panel → Staff Directory: the staff list families read under Staff
// Directory in the parent portal (and staff on the dashboard). Add, edit and
// delete entries here. Writes need `users`, the same as the staff API's.

import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import StaffList from '@/components/staff/StaffList'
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
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-slate-900 lg:text-3xl">Staff Directory</h1>
            <p className="mt-1 max-w-[62ch] text-slate-500">
              The staff list families see under Staff Directory in the parent portal: each person’s role, homeroom, what they teach, and how and when to reach them.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {school && <StaffList school={school} showContactInfo showActions />}
          </div>
        </div>
      </main>
    </>
  )
}
