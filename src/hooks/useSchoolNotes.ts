'use client'

// What the school wrote to a parent about their children. Null until known,
// and when it can't be read: nothing else on the page depends on it.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { notesForChildren } from '@/lib/studentNotes'
import { getSchoolNotes } from '@/services/studentNotesService'
import type { SchoolNote } from '@/services/types/studentNotes'
import { useSelectedChild, useVisibleChildren } from '@/store/useSelectedChildStore'
import { useUserStore } from '@/store/useUserStore'

export function useSchoolNotes(): { notes: SchoolNote[] | null; failed: boolean; reload: () => void } {
  const userId = useUserStore((s) => s.user.id)
  const visible = useVisibleChildren()
  const one = useSelectedChild() !== null
  const [all, setAll] = useState<SchoolNote[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    getSchoolNotes().then(
      (fresh) => !cancelled && (setAll(fresh), setFailed(false)),
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [userId, round])
  const notes = useMemo(() => all && notesForChildren(all, visible, !one), [all, visible, one])
  return { notes, failed, reload: useCallback(() => setRound((n) => n + 1), []) }
}
