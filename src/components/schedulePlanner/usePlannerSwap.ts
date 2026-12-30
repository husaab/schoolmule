'use client'

// Swapping two lessons on a schedule, checked by the planner (POST /schedule-planner/check-swap).
// The swap shows at once; a Must it breaks puts it back and says why, a Prefer it misses stays with
// an amber note, otherwise "Swapped. Everything still fits." The same tones as the describe page.

import { useCallback, useEffect, useRef, useState } from 'react'
import { RESULT } from '@/components/timetableGenerator/copy'
import { toOutcome } from '@/components/timetableGenerator/service'
import { swapSessions } from '@/lib/timetable/sessions'
import { nextPick, uncheckedSwapText, type SwapTone } from '@/lib/timetable/swapUi'
import { appCheckSwap, type SwapCheck } from '@/services/timetableService'
import type { ScheduleSession } from '@/services/types/schedulePlanner'
import { useSchedulePlannerStore } from '@/store/useSchedulePlannerStore'

export type SwapLine = { tone: SwapTone; text: string } | null

/** The planner's own copy of the swapped week, matched lesson by lesson; null when it doesn't match. */
function fromReply(current: ScheduleSession[], reply: unknown[]): ScheduleSession[] | null {
  const byKey = new Map<string, Partial<ScheduleSession>>()
  for (const r of reply) {
    if (r && typeof r === 'object' && 'courseId' in r && 'sessionIndex' in r) {
      const s = r as Partial<ScheduleSession>
      byKey.set(`${s.courseId}:${s.sessionIndex}`, s)
    }
  }
  if (byKey.size !== current.length) return null
  const out: ScheduleSession[] = []
  for (const s of current) {
    const r = byKey.get(`${s.courseId}:${s.sessionIndex}`)
    if (!r) return null
    out.push({ ...s, ...r, courseName: r.courseName || s.courseName, roomId: r.roomId ?? s.roomId ?? null, pinned: s.pinned })
  }
  return out
}

export function usePlannerSwap(on: boolean) {
  const [selected, setSelected] = useState<string | null>(null)
  const [line, setLine] = useState<SwapLine>(null)
  const [checking, setChecking] = useState(false)
  // What each kept swap replaced, newest last, for Undo.
  const [history, setHistory] = useState<ScheduleSession[][]>([])
  const pending = useRef<ScheduleSession[] | null>(null)

  const doSwap = useCallback(async (a: string, b: string) => {
    const st = useSchedulePlannerStore.getState()
    const before = st.workingSessions
    const wasDirty = st.dirty
    const after = swapSessions(before, a, b) as ScheduleSession[]
    if (after.every((s, i) => s === before[i])) return
    st.replaceSessions(after)
    pending.current = after
    setChecking(true)
    setLine({ tone: 'info', text: RESULT.checking })
    const out = await toOutcome<SwapCheck>(() => appCheckSwap({ sessions: after, a, b }))
    setChecking(false)
    const now = useSchedulePlannerStore.getState()
    // Something else changed the grid since (another option, a new generate): this answer is stale.
    if (pending.current !== after || now.workingSessions !== after) {
      if (pending.current === after) pending.current = null
      return setLine(null)
    }
    pending.current = null
    const putBack = (text: string) => {
      now.replaceSessions(before)
      now.setDirty(wasDirty)
      setLine({ tone: 'error', text })
    }
    if (!out.ok) return putBack(uncheckedSwapText(out, RESULT.swapFailed))
    const { tone, message } = out.value
    if (tone !== 'ok' && tone !== 'warn') return putBack(message || RESULT.swapFailed)
    const theirs = Array.isArray(out.value.sessions) ? fromReply(after, out.value.sessions) : null
    if (theirs) now.replaceSessions(theirs)
    setHistory((h) => [...h, before])
    setLine({ tone, text: message || RESULT.swapped })
  }, [])

  const pick = useCallback(
    (key: string) => {
      const out = nextPick(selected, { type: 'pick', key }, { busy: checking })
      setSelected(out.selected)
      if (out.swap) void doSwap(out.swap[0], out.swap[1])
      else if (out.selected && out.selected !== selected) setLine({ tone: 'info', text: RESULT.pickSecond })
      else if (!out.selected && selected) setLine({ tone: 'info', text: RESULT.stopped })
    },
    [selected, checking, doSwap],
  )

  const undo = useCallback(() => {
    const prev = history.at(-1)
    if (!prev || checking) return
    useSchedulePlannerStore.getState().replaceSessions(prev)
    setHistory((h) => h.slice(0, -1))
    setSelected(null)
    setLine({ tone: 'info', text: RESULT.undone })
  }, [history, checking])

  // Escape stops a pick. (Leaving swap mode hides the pick; the page calls forget() as it goes.)
  useEffect(() => {
    if (!on || !selected) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setSelected(null)
      setLine({ tone: 'info', text: RESULT.stopped })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [on, selected])

  /** A new generate, another option or a hand edit: the undo list is about a grid that's gone. */
  const forget = useCallback(() => {
    setHistory([])
    setSelected(null)
    setLine(null)
    pending.current = null
  }, [])

  return { selected: on ? selected : null, line: on ? line : null, checking, canUndo: history.length > 0, pick, undo, forget }
}
