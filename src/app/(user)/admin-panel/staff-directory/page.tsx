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
import PageHeader, { PAGE_BODY, PAGE_LEAD } from '@/components/shell/PageHeader'

export default function StaffDirectoryAdminPage() {
  const school = useUserStore((s) => s.user.school)

  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-sidebar pt-page-top min-h-screen bg-white">
        <PageHeader title="Staff Directory" back={<AdminBackLink />} />
        <div className={`${PAGE_BODY} max-w-4xl`}>
          <p className={PAGE_LEAD}>
            Who’s who at your school and how to reach them. Entries synced with a staff account keep their classes and homeroom up to date by themselves.
          </p>
          {school && <StaffDirectoryVisibility school={school} />}
          <section aria-label="Staff" className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {school && <StaffList school={school} showContactInfo showActions />}
          </section>
        </div>
      </main>
    </>
  )
}
