'use client'

import { useParams } from 'next/navigation'
import ImportFlow from '@/components/listImport/ImportFlow'
import Navbar from '@/components/navbar/Navbar'
import { PAGE } from '@/components/shell/PageHeader'
import Sidebar from '@/components/sidebar/Sidebar'

/** One import (full admins): what we found, the check, and what came in. */
export default function ImportBatchPage() {
  const { batchId } = useParams<{ batchId: string }>()
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <ImportFlow key={batchId} batchId={batchId} />
      </main>
    </>
  )
}
