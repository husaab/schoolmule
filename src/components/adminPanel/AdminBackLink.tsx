'use client'

// "← Admin Panel" in the title row of every admin tool's page, so each one
// leads back to the overview the same way. Hidden for anyone who can't open
// the overview (e.g. a teacher on the whole-school schedule), so it never
// leads to a page that bounces.

import { useAccess } from '@/hooks/useAccess'
import HeaderBack from '@/components/shell/HeaderBack'
import { ADMIN_PANEL_OVERVIEW } from '@/lib/adminPanelNav'

const AdminBackLink = () => {
  const { canOpen } = useAccess()
  if (!canOpen(ADMIN_PANEL_OVERVIEW)) return null
  return <HeaderBack href={ADMIN_PANEL_OVERVIEW}>Admin Panel</HeaderBack>
}

export default AdminBackLink
