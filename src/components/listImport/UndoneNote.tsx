// What undoing an import took out, and what it left and why. Or that there was
// nothing it could take back, and the import is as it was.

import { keptReason, summaryLine } from '@/lib/listImport'
import type { UndoneResult } from '@/services/types/listImport'

const WHAT = { student: 'Student', user: 'Staff', class: 'Class' }
const SHOWN = 50

interface Props {
  /** Null when it was undone and nothing more is known. */
  undone: UndoneResult | null
  /** Nothing could be taken back: the import wasn't undone. */
  nothing?: boolean
}

export default function UndoneNote({ undone, nothing = false }: Props) {
  if (!undone) return <p role="status" className="text-sm text-slate-600">What it added was taken out, except anything that had been changed since.</p>
  const { removed, kept = [] } = undone
  const left = kept.length - SHOWN
  const said = nothing
    ? `Nothing could be taken back.${kept.length ? ' Everything this import added has been used or changed since, so it all stays.' : ''} You can press Undo again later.`
    : `${summaryLine(removed) ? `Taken out: ${summaryLine(removed)}.` : 'The details it filled in were cleared again.'}${undone.kept && !kept.length ? ' Nothing it added is left.' : ''}`
  return (
    <div role="status" className="max-w-3xl">
      <p className="text-[15px] text-slate-900">{said}</p>
      {kept.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold text-slate-900">Kept, because of what happened since</h3>
          <ul className="mt-1 border-t border-line">
            {kept.slice(0, SHOWN).map((record, i) => (
              <li key={`${record.entity}-${record.name}-${i}`} className="flex flex-wrap gap-x-2 border-b border-line py-2 text-sm">
                <span className="font-medium text-slate-900">{record.name}</span>
                <span className="text-slate-600">{WHAT[record.entity]} · {keptReason(record)}</span>
              </li>
            ))}
          </ul>
          {left > 0 && <p className="mt-2 text-sm text-slate-600">and {left.toLocaleString('en-CA')} more</p>}
        </>
      )}
    </div>
  )
}
