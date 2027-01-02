// src/components/highSchool/terms/LeftBehindTerms.tsx
// Shown over the terms once the high school has terms of its own: the classes
// and reporting periods the other terms still hold, and moving them over.
'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button, selectClass } from '@/components/shared/modalKit'
import { closestTerm } from '@/lib/terms'
import { getLeftBehindTerms, moveHighSchoolTerm } from '@/services/highSchoolService'
import type { LeftBehindTerm } from '@/services/types/highSchool'
import type { TermPayload } from '@/services/types/term'
import { useNotificationStore } from '@/store/useNotificationStore'

const plural = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : null)
const holds = (t: LeftBehindTerm) =>
  [plural(t.classes, 'high school class', 'high school classes'), plural(t.periods, 'reporting period', 'reporting periods')].filter(Boolean).join(' and ')

export default function LeftBehindTerms({ terms }: { terms: TermPayload[] }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const own = terms.filter((t) => t.highSchool)
  const [left, setLeft] = useState<LeftBehindTerm[]>([])
  const [target, setTarget] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(() => getLeftBehindTerms().then(setLeft, () => setLeft([])), [])
  const ownIds = own.map((t) => t.termId).join('|')
  useEffect(() => {
    if (ownIds) void load()
  }, [ownIds, load])

  const move = async (from: LeftBehindTerm, toTermId: string) => {
    setBusy(from.termId)
    try {
      const moved = await moveHighSchoolTerm(from.termId, toTermId)
      notify(`Moved to ${moved.to}: ${holds({ ...from, classes: moved.classes, periods: moved.periods }) || 'nothing was left to move'}.`, 'success')
      await load()
    } catch (err) {
      notify(err instanceof Error ? err.message : 'They could not be moved. Try again.', 'error')
    } finally {
      setBusy(null)
    }
  }

  if (!ownIds || left.length === 0) return null
  return (
    <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <p className="font-medium">Move your high school to its own terms</p>
      <ul className="mt-1 divide-y divide-amber-200/70">
        {left.map((t) => {
          const to = target[t.termId] ?? closestTerm(terms.find((x) => x.termId === t.termId), own)!.termId
          return (
            <li key={t.termId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
              <span className="min-w-[14rem] flex-1">{t.name} still has {holds(t)}.</span>
              <select aria-label={`Move ${t.name} to`} value={to} onChange={(e) => setTarget((prev) => ({ ...prev, [t.termId]: e.target.value }))} className={`${selectClass} !w-44`}>
                {own.map((o) => <option key={o.termId} value={o.termId}>{o.name}</option>)}
              </select>
              <Button type="button" variant="secondary" loading={busy === t.termId} disabled={busy !== null} onClick={() => void move(t, to)}>Move them</Button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
