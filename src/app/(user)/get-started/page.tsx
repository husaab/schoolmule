'use client'

import GetStarted from '@/components/getStarted/GetStarted'
import Navbar from '@/components/navbar/Navbar'
import { PAGE } from '@/components/shell/PageHeader'
import Sidebar from '@/components/sidebar/Sidebar'

/** Where a new school's founder lands from /start (full admins). */
export default function GetStartedPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <GetStarted />
      </main>
    </>
  )
}
