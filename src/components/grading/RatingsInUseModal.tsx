'use client'
// A save took ratings off a scale that teachers have already given. Nothing is
// saved until each of them has become another one, or is taken away on purpose.

import { useState } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, ModalBody, ModalFooter, ModalHeader, inputClass, selectClass } from '@/components/shared/modalKit'
import { isRating, ratingOf, ratingOptions, type SchoolGrading } from '@/reportkit/grading'
import { orphanKey, percentTyped, ratingOrphanLine, replacementsOf } from '@/lib/gradingPage'
import type { RatingOrphan, RatingReplacements } from '@/services/types/schoolGrading'

const CLEAR = ' clear'

interface Props {
  orphans: RatingOrphan[]
  draft: SchoolGrading
  busy: boolean
  onClose: () => void
  onSave: (replace: RatingReplacements) => void
}

function Body({ orphans, draft, busy, onClose, onSave }: Props) {
  const [answers, setAnswers] = useState<Record<string, string | null | undefined>>({})
  const set = (key: string, value: string | null | undefined) => setAnswers((a) => ({ ...a, [key]: value }))
  const ready = orphans.every((o) => answers[orphanKey(o)] === null || isRating(answers[orphanKey(o)], draft, o.grade, o.documentType))
  const replace = ready ? replacementsOf(orphans, answers) : null
  const total = orphans.reduce((n, o) => n + o.count, 0)
  return (
    <>
      <ModalHeader title="What do these ratings become?" icon={ExclamationTriangleIcon} tone="warning" />
      <ModalBody>
        <ConfirmBody tone="warning">Teachers have already given ratings that aren’t on your new scale. Choose what each one becomes. Nothing is saved until you do.</ConfirmBody>
        <ul className="space-y-4">
          {orphans.map((o) => {
            const key = orphanKey(o)
            const answer = answers[key]
            const percent = ratingOf(draft, o.grade, o.documentType).kind === 'percent'
            return (
              <li key={key} data-testid="orphan">
                <label className="block">
                  <span className="mb-1.5 block text-sm font-medium text-slate-700">{ratingOrphanLine(o)}</span>
                  <span className="flex gap-2">
                    {percent && answer !== null && (
                      <input value={answer ?? ''} inputMode="numeric" placeholder="0 to 100" aria-label={`${o.rating} becomes, percent`} onChange={(e) => { const n = percentTyped(e.target.value); set(key, Number.isFinite(n) ? String(n) : undefined) }} className={inputClass} />
                    )}
                    {percent ? (
                      <Button type="button" variant="secondary" className="shrink-0" onClick={() => set(key, answer === null ? undefined : null)}>{answer === null ? 'Taken away. Undo' : 'Take it away'}</Button>
                    ) : (
                      <select value={answer === null ? CLEAR : answer ?? ''} onChange={(e) => set(key, e.target.value === CLEAR ? null : e.target.value || undefined)} className={selectClass}>
                        <option value="">Choose what it becomes</option>
                        {ratingOptions(draft, o.grade, o.documentType).map((r) => <option key={r.value} value={r.value}>{r.label ? `${r.value} (${r.label})` : r.value}</option>)}
                        <option value={CLEAR}>Take it away: the skill is left blank</option>
                      </select>
                    )}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Go back</Button>
        <Button type="button" loading={busy} disabled={!replace} onClick={() => replace && onSave(replace)}>Save and change {total.toLocaleString('en-CA')} {total === 1 ? 'rating' : 'ratings'}</Button>
      </ModalFooter>
    </>
  )
}

export default function RatingsInUseModal({ orphans, ...rest }: Omit<Props, 'orphans'> & { orphans: RatingOrphan[] | null }) {
  return (
    <Modal isOpen={orphans !== null} onClose={() => { if (!rest.busy) rest.onClose() }} size="lg" ariaLabel="What do these ratings become?" closeOnEscape>
      {orphans && <Body orphans={orphans} {...rest} />}
    </Modal>
  )
}
