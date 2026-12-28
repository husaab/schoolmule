'use client'

import { Suspense } from 'react'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import { PAGE } from '@/components/shell/PageHeader'
import MediaLibrary from '@/components/media-library/MediaLibrary'

// The school's shared photos and files, for staff (the `media` permission).
export default function MediaLibraryPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className={PAGE}>
        <Suspense fallback={null}>
          <MediaLibrary />
        </Suspense>
      </main>
    </>
  )
}
