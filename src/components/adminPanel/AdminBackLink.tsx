'use client'

// "← Admin Panel" above the title of every admin tool's page, so each one
// leads back to the overview the same way. Hidden for anyone who can't open
// the overview (e.g. a teacher on the whole-school schedule), so it never
// leads to a page that bounces.

import Link from 'next/link'
import { ArrowLeftIcon } from '@heroicons/react/24/outline'
import { useAccess } from '@/hooks/useAccess'
import { ADMIN_PANEL_OVERVIEW } from '@/lib/adminPanelNav'

const AdminBackLink = ({ className = '' }: { className?: string }) => {
  const { canOpen } = useAccess()
  if (!canOpen(ADMIN_PANEL_OVERVIEW)) return null
  return (
    <Link
      href={ADMIN_PANEL_OVERVIEW}
      className={`${className} inline-flex items-center gap-1 rounded text-xs font-medium text-slate-500 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
    >
      <ArrowLeftIcon className="h-3.5 w-3.5" /> Admin Panel
    </Link>
  )
}

export default AdminBackLink
