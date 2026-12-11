'use client'

// Admin Panel → School Bells: bell times, one-day changes, sounds, and the
// device by the speakers that rings them. Needs `bells`.

import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import AdminBackLink from '@/components/adminPanel/AdminBackLink'
import BellsScreen from '@/components/bells/BellsScreen'

export default function SchoolBellsPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="lg:ml-72 pt-20 min-h-screen bg-slate-50">
        <div className="mx-auto max-w-6xl p-6 lg:p-8">
          <AdminBackLink />
          <BellsScreen />
        </div>
      </main>
    </>
  )
}
