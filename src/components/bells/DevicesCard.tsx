'use client'

import { useState } from 'react'
import { ComputerDesktopIcon, DeviceTabletIcon, LinkIcon, PencilIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import MenuButton from '@/components/shared/MenuButton'
import { Button } from '@/components/shared/modalKit'
import { deleteBellDevice, renameBellDevice } from '@/services/bellService'
import { DEVICE_TONE, lastRangText, missedText, type DeviceTone } from '@/lib/bells/page'
import type { BellDevice, BellsPage } from '@/services/types/bells'
import { CardAction, CardShell, ConfirmModal, NameModal, useBellToast } from './parts'

const DOT: Record<DeviceTone, string> = { good: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-rose-500', neutral: 'bg-slate-300' }
const TEXT: Record<DeviceTone, string> = { good: 'text-emerald-700', warn: 'text-amber-700', bad: 'text-rose-700', neutral: 'text-slate-500' }

export default function DevicesCard({ page, onAdd, onConnect, onChanged }: {
  page: BellsPage
  onAdd: () => void
  /** Get a new code for a device. */
  onConnect: (device: BellDevice) => void
  onChanged: () => Promise<void>
}) {
  const [open, setOpen] = useState<{ kind: 'rename' | 'remove'; device: BellDevice } | null>(null)
  const toast = useBellToast()
  const close = () => setOpen(null)

  return (
    <CardShell title="Bell devices" action={page.devices.length > 0 && <CardAction onClick={onAdd}><PlusIcon className="h-4 w-4" /> Add</CardAction>}>
      {page.devices.length === 0 ? (
        <div className="px-5 py-6 text-center">
          <p className="text-sm text-slate-600">A tablet or computer you leave by your speakers. It rings the bells over Bluetooth or a cable.</p>
          <Button className="mt-4" onClick={onAdd}>Add a bell device</Button>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {page.devices.map((d) => {
              const tone = DEVICE_TONE[d.health.state]
              const Icon = d.platform === 'web' ? ComputerDesktopIcon : DeviceTabletIcon
              const missed = missedText(d, page.today)
              const last = lastRangText(d, page.today)
              return (
                <li key={d.id} className="flex items-start gap-3 px-5 py-3.5">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{d.name}</p>
                    <p className={`mt-0.5 flex items-baseline gap-1.5 text-sm ${TEXT[tone]}`}>
                      <span aria-hidden="true" className={`h-2 w-2 shrink-0 translate-y-[-1px] rounded-full ${DOT[tone]}`} />
                      <span>{d.health.line}</span>
                    </p>
                    {last && <p className="mt-0.5 text-xs text-slate-500 first-letter:uppercase">{last}</p>}
                    {missed && <p className="mt-0.5 text-xs text-rose-700 first-letter:uppercase">{missed}</p>}
                    {!d.paired && (
                      <button type="button" onClick={() => onConnect(d)} className="mt-1 cursor-pointer text-sm font-medium text-cyan-700 hover:text-cyan-800">Get a code</button>
                    )}
                  </div>
                  <MenuButton
                    label={`More for ${d.name}`}
                    items={[
                      { key: 'rename', label: 'Rename', icon: PencilIcon, onSelect: () => setOpen({ kind: 'rename', device: d }) },
                      { key: 'code', label: d.paired ? 'Set up on another device' : 'Get a code', icon: LinkIcon, onSelect: () => onConnect(d) },
                      { key: 'remove', label: 'Remove', icon: TrashIcon, danger: true, onSelect: () => setOpen({ kind: 'remove', device: d }) },
                    ]}
                  />
                </li>
              )
            })}
          </ul>
          <p className="border-t border-slate-100 px-5 py-3 text-xs leading-relaxed text-slate-500">
            We can’t tell whether your amplifier is on or connected. Press Test bell on the device each morning.
          </p>
        </>
      )}

      {open?.kind === 'rename' && (
        <NameModal
          title="Rename device" label="Name" action="Save" maxLength={40} initial={open.device.name}
          onSave={async (name) => {
            await renameBellDevice(open.device.id, name)
            toast.saved('Device renamed')
            await onChanged()
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'remove' && (
        <ConfirmModal
          title={`Remove ${open.device.name}?`} action="Remove"
          body="It stops ringing bells at once. To use it again, add it as a new device."
          onConfirm={async () => {
            await deleteBellDevice(open.device.id)
            toast.saved('Device removed')
            await onChanged()
          }}
          onClose={close}
        />
      )}
    </CardShell>
  )
}
