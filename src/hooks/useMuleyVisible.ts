// src/hooks/useMuleyVisible.ts
// Whether Muley shows on this page for this person (lib/muley/visibility),
// for the panel (MuleyHost) and every Ask Muley button alike. MuleyHost asks
// the server; until it has answered, there is no button.
'use client'

import { usePathname } from 'next/navigation'
import { muleyVisible } from '@/lib/muley/visibility'
import { useImpersonationStore } from '@/store/useImpersonationStore'
import { useMuleyStore } from '@/store/useMuleyStore'
import { useUserStore } from '@/store/useUserStore'

export function useMuleyVisible(): boolean {
  const pathname = usePathname() || '/'
  const user = useUserStore((s) => s.user)
  const previewing = useImpersonationStore((s) => Boolean(s.session))
  const config = useMuleyStore((s) => s.config)
  return muleyVisible({ pathname, user, previewing, config })
}
