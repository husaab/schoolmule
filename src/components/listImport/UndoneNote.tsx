// What undoing an import took out, and what it left and why.

import { keptReason, summaryLine } from '@/lib/listImport'
import type { ImportUndone } from '@/services/types/listImport'

const WHAT: Record<string, string> = { student: 'Student', user: 'Staff', class: 'Class', guardian_link: 'Parent' }
const SHOWN = 50

export default function UndoneNote({ undone }: { /** Null when it was undone and nothing more is known. */ undone: ImportUndone | null }) {
  if (!undone) return <p role="status" className="text-sm text-slate-600">What it added was taken out, except anything that had been changed since.</p>
  const { removed, kept } = undone
  const left = kept.length - SHOWN
  return (
    <div role="status" className="max-w-3xl">
      <p className="text-[15px] text-slate-900">
        {summaryLine(removed) ? `Taken out: ${summaryLine(removed)}.` : 'Nothing was taken out.'}
        {!kept.length && ' Nothing it added is left.'}
      </p>
      {kept.length > 0 && (
        <>
          <h3 className="mt-4 text-sm font-semibold text-slate-900">Kept, because of what happened since</h3>
          <ul className="mt-1 border-t border-line">
            {kept.slice(0, SHOWN).map(({ entity, name, reason }, i) => (
              <li key={`${entity}-${name}-${i}`} className="flex flex-wrap gap-x-2 border-b border-line py-2 text-sm">
                <span className="font-medium text-slate-900">{name}</span>
                <span className="text-slate-600">{WHAT[entity] ?? 'Record'} · {keptReason(reason)}</span>
              </li>
            ))}
          </ul>
          {left > 0 && <p className="mt-2 text-sm text-slate-600">and {left.toLocaleString('en-CA')} more</p>}
        </>
      )}
    </div>
  )
}
