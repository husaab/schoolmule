'use client'

import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import PageHeader, { PAGE } from '@/components/shell/PageHeader'

/** Where a new school's founder lands from /start. The setup checklist goes here. */
export default function GetStartedPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <PageHeader title="Get started" />
      </main>
    </>
  )
}
