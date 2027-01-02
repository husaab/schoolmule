// src/hooks/useListImportOn.ts
// Whether to list "Bring in your lists" for the signed-in user: a full admin,
// where the server has it on. Asks the server the first time.
'use client'

import { useEffect } from 'react'
import { isFullAdmin } from '@/lib/permissions'
import { useListImportStore } from '@/store/useListImportStore'
import { useUserStore } from '@/store/useUserStore'

export function useListImportOn(): boolean {
  const user = useUserStore((s) => s.user)
  const owner = user.id && user.school && isFullAdmin(user) ? `${user.id}:${user.school}` : null
  const on = useListImportStore((s) => s.owner === owner && s.on === true)
  const ask = useListImportStore((s) => s.ask)
  useEffect(() => { if (owner) void ask(owner) }, [owner, ask])
  return owner !== null && on
}
