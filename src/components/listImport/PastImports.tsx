'use client'

// The imports so far, newest first: a draft can be continued or thrown
// away, and one that is in can be undone for 30 days.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { TrashIcon } from '@heroicons/react/24/outline'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import { headerButton } from '@/components/shell/PageHeader'
import PageSection from '@/components/shell/PageSection'
import { canUndo, importPath, importState, importTime, listCounts, summaryLine } from '@/lib/listImport'
import type { ImportListItem } from '@/services/types/listImport'
import { discardRequest, undoRequest, type UndoOutcome } from './requests'
import UndoneNote from './UndoneNote'

const TONE = { todo: 'bg-amber-50 text-amber-800', done: 'bg-emerald-50 text-emerald-700', quiet: 'bg-fill text-slate-600' }

function when({ status, createdAt, appliedAt }: ImportListItem): string {
  if (status === 'applied' && appliedAt) return `Brought in ${importTime(appliedAt)}`
  if (status === 'failed') return `Started ${importTime(createdAt)} · Nothing was saved`
  return `Started ${importTime(createdAt)}`
}

interface Props {
  imports: ImportListItem[]
  onChange: (imports: ImportListItem[]) => void
}

export default function PastImports({ imports, onChange }: Props) {
  const [asking, setAsking] = useState<ConfirmRequest | null>(null)
  const [lastUndo, setLastUndo] = useState<UndoOutcome | null>(null)
  const now = useMemo(() => new Date(), [imports]) // eslint-disable-line react-hooks/exhaustive-deps

  const askUndo = (item: ImportListItem) => setAsking(undoRequest(item, (outcome) => {
    setLastUndo(outcome)
    if (outcome.undone) onChange(imports.map((i) => (i.batchId === item.batchId ? { ...i, status: 'undone' } : i)))
  }))
  const askDiscard = (item: ImportListItem) => setAsking(discardRequest(item, () => onChange(imports.filter((i) => i.batchId !== item.batchId))))

  if (!imports.length) return null
  return (
    // The link to it from a drop that was turned down (YOUR_IMPORTS_PATH).
    <div id="imports" className="scroll-mt-24">
      <PageSection title="Your imports">
        {lastUndo && <div className="mb-4 rounded-lg bg-side px-4 py-3"><UndoneNote undone={lastUndo.result} nothing={!lastUndo.undone} /></div>}
        <ul className="border-t border-line">
          {imports.map((item) => {
            const { label, tone } = importState(item.status)
            const title = summaryLine(listCounts(item)) ?? 'Your lists'
            return (
              <li key={item.batchId} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <Link href={importPath(item.batchId)} className="rounded font-medium text-slate-900 hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">{title}</Link>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}>{label}</span>
                  </p>
                  <p className="break-words text-sm text-slate-600">
                    {[when(item), item.summary?.files?.join(', ')].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {item.status === 'draft' && (
                  <div className="flex gap-2">
                    <Link href={importPath(item.batchId)} aria-label={`Continue with ${title}`} className={headerButton}>Continue</Link>
                    <button type="button" onClick={() => askDiscard(item)} aria-label={`Throw away ${title}`} className={headerButton}>
                      <TrashIcon className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
                {canUndo(item, now) && (
                  <button type="button" onClick={() => askUndo(item)} aria-label={`Undo ${title}`} className={headerButton}>Undo</button>
                )}
              </li>
            )
          })}
        </ul>
        <ConfirmActionModal request={asking} onClose={() => setAsking(null)} />
      </PageSection>
    </div>
  )
}
