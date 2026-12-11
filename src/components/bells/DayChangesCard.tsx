'use client'

import { useState } from 'react'
import { PencilIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import MenuButton from '@/components/shared/MenuButton'
import { deleteBellDay } from '@/services/bellService'
import { plural, shortDate } from '@/lib/bells/format'
import type { BellDay } from '@/services/types/bells'
import { CardAction, CardShell, ConfirmModal, useBellToast } from './parts'

export default function DayChangesCard({ days, onAdd, onEdit, onChanged }: {
  days: readonly BellDay[]
  onAdd: () => void
  onEdit: (day: BellDay) => void
  onChanged: () => Promise<void>
}) {
  const [removing, setRemoving] = useState<BellDay | null>(null)
  const toast = useBellToast()

  return (
    <CardShell title="One-day changes" action={<CardAction onClick={onAdd}><PlusIcon className="h-4 w-4" /> Add</CardAction>}>
      {days.length === 0 ? (
        <p className="px-5 py-5 text-sm text-slate-500">None. Use one for an early dismissal or an assembly.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {days.map((d) => (
            <li key={d.date} className="flex items-center gap-3 px-5 py-2.5">
              <button type="button" onClick={() => onEdit(d)} className="min-w-0 flex-1 cursor-pointer rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
                <span className="block text-sm font-medium text-slate-900">{shortDate(d.date)}</span>
                <span className="block truncate text-xs text-slate-500">
                  {d.silent ? 'No bells' : plural(d.bells.length, 'bell')}{d.note ? `, ${d.note}` : ''}
                </span>
              </button>
              <MenuButton
                label={`More for ${shortDate(d.date)}`}
                items={[
                  { key: 'edit', label: 'Edit', icon: PencilIcon, onSelect: () => onEdit(d) },
                  { key: 'remove', label: 'Remove', icon: TrashIcon, danger: true, onSelect: () => setRemoving(d) },
                ]}
              />
            </li>
          ))}
        </ul>
      )}
      {removing && (
        <ConfirmModal
          title="Remove this change?" action="Remove" body={`${shortDate(removing.date)} goes back to its usual bells.`}
          onConfirm={async () => {
            await deleteBellDay(removing.date)
            toast.saved('Back to the usual bells')
            await onChanged()
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </CardShell>
  )
}
