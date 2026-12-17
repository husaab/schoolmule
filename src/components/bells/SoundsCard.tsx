'use client'

import { useRef, useState } from 'react'
import { ArrowUpTrayIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline'
import MenuButton from '@/components/shared/MenuButton'
import { deleteBellSound, updateBellSound, uploadBellSound } from '@/services/bellService'
import { SOUND_TEXT, soundLengthText } from '@/lib/bells/page'
import { BUILTIN_SOUNDS, MAX_SOUND_BYTES } from '@/lib/bells/sounds'
import type { BellSound } from '@/services/types/bells'
import { CardAction, CardShell, ConfirmModal, PlayButton, useBellToast } from './parts'
import SoundModal from './SoundModal'
import { useSoundPreview } from './useSoundPreview'

type Open = { kind: 'upload'; file: File } | { kind: 'edit' | 'delete'; sound: BellSound } | null

export default function SoundsCard({ sounds, onChanged }: { sounds: readonly BellSound[]; onChanged: () => Promise<void> }) {
  const [open, setOpen] = useState<Open>(null)
  const input = useRef<HTMLInputElement>(null)
  const preview = useSoundPreview(sounds)
  const toast = useBellToast()
  const close = () => setOpen(null)

  const choose = (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_SOUND_BYTES) return toast.failed(new Error(SOUND_TEXT.tooBig))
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
        {sounds.map((s) => {
          const length = soundLengthText(s)
          return (
            <li key={s.id} className="flex items-center gap-3 px-5 py-2.5">
              <PlayButton sound={s.id} name={s.name} preview={preview} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-slate-800">{s.name}</span>
                {length && <span className="block text-xs tabular-nums text-slate-500">{length}</span>}
              </span>
              <MenuButton
                label={`More for ${s.name}`}
                items={[
                  { key: 'edit', label: 'Edit', icon: PencilIcon, onSelect: () => setOpen({ kind: 'edit', sound: s }) },
                  { key: 'delete', label: 'Delete', icon: TrashIcon, danger: true, onSelect: () => setOpen({ kind: 'delete', sound: s }) },
                ]}
              />
            </li>
          )
        })}
      </ul>
      <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">{SOUND_TEXT.limits}</p>

      {open?.kind === 'upload' && (
        <SoundModal
          title="Upload a sound" action="Upload"
          source={{ kind: 'file', file: open.file }}
          initial={{ name: open.file.name.replace(/\.[^.]+$/, '').slice(0, 60), startMs: null, endMs: null }}
          onSave={async ({ name, ...part }) => {
            await uploadBellSound(open.file, name, part)
            await done('Sound added')
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'edit' && (
        <SoundModal
          title="Edit sound" action="Save"
          source={{ kind: 'url', url: open.sound.url }}
          initial={open.sound}
          onSave={async ({ name, startMs, endMs }) => {
            await updateBellSound(open.sound.id, { name, startMs, endMs })
            await done('Sound saved')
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
