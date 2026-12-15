'use client'

// Mounted once for every signed-in page: staff accounts tell the server
// SchoolMule is open (useSeenAtSchoolPing). Not during an admin's read-only
// "view as" preview, which may not write anything.

import { useUserStore } from '@/store/useUserStore'
import { useImpersonationStore } from '@/store/useImpersonationStore'
import { useSeenAtSchoolPing } from '@/hooks/useSeenAtSchoolPing'

export default function SeenAtSchoolPing() {
  const role = useUserStore((s) => s.user.role)
  const previewing = useImpersonationStore((s) => !!s.session)
  useSeenAtSchoolPing((role === 'ADMIN' || role === 'TEACHER') && !previewing)
  return null
}
