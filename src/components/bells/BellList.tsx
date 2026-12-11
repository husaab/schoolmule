'use client'

import { DocumentDuplicateIcon, PencilIcon, PlusIcon, TrashIcon, BellAlertIcon, TableCellsIcon } from '@heroicons/react/24/outline'
import MenuButton from '@/components/shared/MenuButton'
import { Button } from '@/components/shared/modalKit'
import EmptyState from '@/components/ui/EmptyState'
import { clock } from '@/lib/bells/format'
import { ringForText } from '@/lib/bells/page'
import { soundName } from '@/lib/bells/sounds'
import type { Bell, BellsPage } from '@/services/types/bells'
import { CardAction, CardShell, DayLetters, Switch } from './parts'

export default function BellList({ page, busyId, onAdd, onFill, onEdit, onCopy, onDelete, onToggle, onPause }: {
  page: BellsPage
  /** The bell whose switch is being saved. */
  busyId: string | null
  onAdd: () => void
  onFill: () => void
  onEdit: (bell: Bell) => void
  onCopy: (bell: Bell) => void
  onDelete: (bell: Bell) => void
  onToggle: (bell: Bell, on: boolean) => void
  onPause: (paused: boolean) => void
}) {
  const { bells, sounds, settings, timetable } = page
  const fill = timetable && (
    <CardAction onClick={onFill}>
      <TableCellsIcon className="h-4 w-4" /> Fill from timetable
    </CardAction>
  )

  if (bells.length === 0) {
    return (
      <CardShell title="Bells">
        <EmptyState
          icon={BellAlertIcon}
          title="No bells yet"
          description={timetable ? 'Add your first bell, or fill them in from your timetable.' : 'Add the first time your bell should ring.'}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button onClick={onAdd}><PlusIcon className="h-4 w-4" /> Add bell</Button>
              {timetable && <Button variant="secondary" onClick={onFill}>Fill from timetable</Button>}
            </div>
          }
        />
      </CardShell>
    )
  }

  return (
    <CardShell title="Bells" action={fill}>
      <ul className="divide-y divide-slate-100">
        {bells.map((bell) => {
          const quiet = !bell.enabled || !settings.enabled
          const name = `${clock(bell.timeMin)}${bell.label ? ` ${bell.label}` : ''}`
          return (
            <li key={bell.id} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50/70">
              <button
                type="button"
                onClick={() => onEdit(bell)}
                className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
              >
                <span className={`w-28 shrink-0 font-display text-lg font-semibold tabular-nums ${quiet ? 'text-slate-400' : 'text-slate-900'}`}>{clock(bell.timeMin)}</span>
                <span className="min-w-40 flex-1">
                  <span className={`block truncate text-sm font-medium ${quiet ? 'text-slate-400' : 'text-slate-800'}`}>{bell.label || 'Bell'}</span>
                  <span className="block text-xs text-slate-500">{soundName(bell.sound, sounds)}, {ringForText(bell.ringSeconds)}</span>
                </span>
                <DayLetters days={bell.days} dim={quiet} />
              </button>
              <Switch on={bell.enabled} label={`${name} on`} disabled={busyId === bell.id} onChange={(on) => onToggle(bell, on)} />
              <MenuButton
                label={`More for ${name}`}
                items={[
                  { key: 'edit', label: 'Edit', icon: PencilIcon, onSelect: () => onEdit(bell) },
                  { key: 'copy', label: 'Duplicate', icon: DocumentDuplicateIcon, onSelect: () => onCopy(bell) },
                  { key: 'delete', label: 'Delete', icon: TrashIcon, danger: true, onSelect: () => onDelete(bell) },
                ]}
              />
            </li>
          )
        })}
      </ul>
      <div className="flex items-center justify-between gap-4 rounded-b-2xl border-t border-slate-100 bg-slate-50/60 px-5 py-3">
        <p className="text-sm text-slate-600">Pause all bells</p>
        <Switch on={!settings.enabled} label="Pause all bells" onChange={onPause} />
      </div>
    </CardShell>
  )
}
