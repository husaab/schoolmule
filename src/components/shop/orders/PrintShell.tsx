'use client'

// The frame of a page made to be printed (packing slips, totals, the QR
// poster): the app around it on screen, and only the page's own content on
// paper. The browser's print dialog does the rest.

import React from 'react'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import { PAGE_BODY } from '@/components/shell/PageHeader'

export default function PrintShell({ header, toolbar, children, width = 'max-w-4xl', pageStyle = '@page { margin: 12mm; }' }: { header: React.ReactNode; toolbar: React.ReactNode; children: React.ReactNode; width?: string; pageStyle?: string }) {
  return (
    <>
      <style>{`${pageStyle} @media print { html, body { background: #fff !important; } }`}</style>
      <div className="print:hidden">
        <Navbar />
        <Sidebar />
      </div>
      <main className="min-h-screen bg-white pt-page-top lg:ml-sidebar print:m-0 print:min-h-0 print:bg-white print:p-0">
        <div className="print:hidden">{header}</div>
        <div className={`${PAGE_BODY} flex w-full ${width} flex-col gap-5 print:block print:max-w-none print:p-0`}>
          <div className="flex flex-col gap-5 print:hidden">{toolbar}</div>
          {children}
        </div>
      </main>
    </>
  )
}
