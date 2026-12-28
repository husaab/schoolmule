'use client'

import { Suspense } from 'react'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import OpenLink from '@/components/media-library/OpenLink'

// Where a copied Media Library link leads (/media-library/open?folder= or ?file=).
export default function MediaLinkPage() {
  return (
    <>
      <Navbar />
      <Sidebar />
      <main className="min-h-screen bg-white pt-page-top lg:ml-sidebar">
        <div className="mx-auto max-w-[1800px] p-4 sm:p-6 lg:p-8">
          <Suspense fallback={null}>
            <OpenLink />
          </Suspense>
        </div>
      </main>
    </>
  )
}
