'use client'

import { Suspense } from 'react'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import MediaLibrary from '@/components/media-library/MediaLibrary'

// The school's shared photos and files, for staff (the `media` permission).
export default function MediaLibraryPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="min-h-screen bg-slate-50 pt-20 lg:ml-72">
        <div className="mx-auto max-w-[1800px] p-4 pb-28 sm:p-6 sm:pb-28 lg:p-8 lg:pb-28">
          <Suspense fallback={null}>
            <MediaLibrary />
          </Suspense>
        </div>
      </main>
    </>
  )
}
