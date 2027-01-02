'use client'

import React from 'react'
import Navbar from '@/components/navbar/Navbar'
import Sidebar from '@/components/sidebar/Sidebar'
import ParentBottomNav from '@/components/parent/ParentBottomNav'
import PageHeader, { PAGE, PAGE_BODY, PAGE_LEAD } from '@/components/shell/PageHeader'

interface ParentPageShellProps {
  title: string
  /** A short fact beside the title: "3 unread". */
  meta?: React.ReactNode
  /** One sentence under it, when it says something the title doesn't. */
  lead?: string
  /** The way back (HeaderBack), first in the title row. */
  back?: React.ReactNode
  /** The page's own buttons and pickers, e.g. a term picker. */
  actions?: React.ReactNode
  /** The page's one main button. */
  primary?: React.ReactNode
  children: React.ReactNode
}

/**
 * Standard scaffold for every parent-portal page: sidebar, the title row with
 * Ask Muley, and the phone tab bar below lg.
 */
export default function ParentPageShell({ title, meta, lead, back, actions, primary, children }: ParentPageShellProps) {
  return (
    <>
      <Navbar />
      <Sidebar />
      {/* pb-24: room for the phone tab bar below lg. */}
      <main className={`${PAGE} pb-24 lg:pb-0`}>
        <PageHeader title={title} meta={meta} back={back} actions={actions} primary={primary} />
        <div className={`${PAGE_BODY} max-w-7xl`}>
          {lead && <p className={PAGE_LEAD}>{lead}</p>}
          {children}
        </div>
      </main>
      <ParentBottomNav />
    </>
  )
}
