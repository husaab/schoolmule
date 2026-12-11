'use client'

import { useRef, useState } from 'react'
import { ArrowUpTrayIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline'
import MenuButton from '@/components/shared/MenuButton'
import { deleteBellSound, renameBellSound, uploadBellSound } from '@/services/bellService'
import { BUILTIN_SOUNDS } from '@/lib/bells/sounds'
import type { BellSound } from '@/services/types/bells'
import { CardAction, CardShell, ConfirmModal, NameModal, PlayButton, useBellToast } from './parts'
import { useSoundPreview } from './useSoundPreview'

const MAX_BYTES = 2 * 1024 * 1024
type Open = { kind: 'upload'; file: File } | { kind: 'rename' | 'delete'; sound: BellSound } | null

export default function SoundsCard({ sounds, onChanged }: { sounds: readonly BellSound[]; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState<Open>(null)
  const input = useRef<HTMLInputElement>(null)
  const preview = useSoundPreview(sounds)
  const toast = useBellToast()
  const close = () => setOpen(null)

  const choose = (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_BYTES) return toast.failed(new Error('A sound can be up to 2 MB.'))
    setOpen({ kind: 'upload', file })
  }
  const done = async (message: string) => {
    toast.saved(message)
    await onChanged()
  }

  return (
    <CardShell title="Sounds" action={<CardAction onClick={() => input.current?.click()}><ArrowUpTrayIcon className="h-4 w-4" /> Upload</CardAction>}>
      <input
        ref={input}
        type="file"
        accept=".mp3,.wav,audio/mpeg,audio/wav"
        className="hidden"
        aria-label="Upload a sound"
        onChange={(e) => {
          choose(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <ul className="divide-y divide-slate-100">
        {BUILTIN_SOUNDS.map((s) => (
          <li key={s.id} className="flex items-center gap-3 px-5 py-2.5">
            <PlayButton sound={s.id} name={s.name} preview={preview} />
            <span className="flex-1 text-sm text-slate-800">{s.name}</span>
          </li>
        ))}
        {sounds.map((s) => (
          <li key={s.id} className="flex items-center gap-3 px-5 py-2.5">
            <PlayButton sound={s.id} name={s.name} preview={preview} />
            <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{s.name}</span>
            <MenuButton
              label={`More for ${s.name}`}
              items={[
                { key: 'rename', label: 'Rename', icon: PencilIcon, onSelect: () => setOpen({ kind: 'rename', sound: s }) },
                { key: 'delete', label: 'Delete', icon: TrashIcon, danger: true, onSelect: () => setOpen({ kind: 'delete', sound: s }) },
              ]}
            />
          </li>
        ))}
      </ul>
      <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">Upload an mp3 or wav, up to 2 MB.</p>

      {open?.kind === 'upload' && (
        <NameModal
          title="Upload a sound" label="Name" action="Upload" maxLength={60}
          initial={open.file.name.replace(/\.[^.]+$/, '').slice(0, 60)}
          onSave={async (name) => {
            await uploadBellSound(open.file, name)
            await done('Sound added')
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'rename' && (
        <NameModal
          title="Rename sound" label="Name" action="Save" maxLength={60} initial={open.sound.name}
          onSave={async (name) => {
            await renameBellSound(open.sound.id, name)
            await done('Sound renamed')
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'delete' && (
        <ConfirmModal
          title="Delete this sound?" action="Delete" body={`“${open.sound.name}” will be removed for good.`}
          onConfirm={async () => {
            await deleteBellSound(open.sound.id)
            await done('Sound deleted')
          }}
          onClose={close}
        />
      )}
    </CardShell>
  )
}
