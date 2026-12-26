// src/components/observe/schools/SchoolMediaModal.tsx
// Observe → Schools → Media Library: on or off for a school, its storage limit,
// what it uses and about how much was downloaded this month. Turning it off
// hides the library and keeps every file.
'use client'

import { useState } from 'react'
import { PhotoIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, inputClass, ModalBody, ModalFooter, ModalHeader, RecordFacts } from '@/components/shared/modalKit'
import { formatSize } from '@/lib/media/library'
import { setSchoolMediaLibrary } from '@/services/observeSchoolsService'
import type { ObserveSchool, SchoolMediaLibrary } from '@/services/types/observeSchools'
import { useNotificationStore } from '@/store/useNotificationStore'

const GB = 1024 ** 3

function Body({ school, media, onClose, onChanged }: { school: ObserveSchool; media: SchoolMediaLibrary; onClose: () => void; onChanged: () => void }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [enabled, setEnabled] = useState(media.enabled)
  const [families, setFamilies] = useState(media.familiesEnabled)
  const [limit, setLimit] = useState(String(Math.round((media.limitBytes / GB) * 10) / 10))
  const [saving, setSaving] = useState(false)
  const limitGb = Number(limit)
  const valid = Number.isFinite(limitGb) && limitGb >= 1 && limitGb <= 5000

  const save = async () => {
    setSaving(true)
    try {
      await setSchoolMediaLibrary(school.code, { enabled, familiesEnabled: families, limitGb })
      notify(`Media Library saved for ${school.name}`, 'success')
      onChanged()
      onClose()
    } catch (err) {
      notify(err instanceof Error && err.message ? err.message : 'It couldn’t be saved', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (valid) void save() }}>
      <ModalHeader title="Media Library" subtitle={school.name} icon={PhotoIcon} />
      <ModalBody>
        <RecordFacts facts={[
          { label: 'Storage used', value: formatSize(media.usedBytes) },
          { label: 'Downloads this month', value: `about ${formatSize(media.downloadsThisMonth)}` },
          { label: 'Of that, by families', value: `about ${formatSize(media.familyDownloadsThisMonth)}` },
        ]} />
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="mt-0.5 h-4 w-4 cursor-pointer accent-cyan-600" />
          <span>
            <span className="block text-sm font-medium text-slate-800">On for this school</span>
            <span className="block text-xs text-slate-500">Staff with the Media Library permission see it in their menu. Turning it off hides it and keeps every file.</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={families} onChange={(e) => setFamilies(e.target.checked)} className="mt-0.5 h-4 w-4 cursor-pointer accent-cyan-600" />
          <span>
            <span className="block text-sm font-medium text-slate-800">Sharing with families</span>
            <span className="block text-xs text-slate-500">Whoever manages the library can share a folder as a photo album. Turning it off hides every album from parents at once; turning it on again brings them back.</span>
          </span>
        </label>
        <Field label="Storage limit (GB)" htmlFor="media-limit" hint="Uploads stop at the limit. Nothing is ever deleted to make room.">
          <input id="media-limit" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} className={inputClass} aria-invalid={!valid} />
        </Field>
        {!valid && <p role="alert" className="text-sm text-rose-600">Enter a limit from 1 to 5000 GB.</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={saving} disabled={!valid}>Save</Button>
      </ModalFooter>
    </form>
  )
}

export default function SchoolMediaModal({ school, onClose, onChanged }: { school: ObserveSchool | null; onClose: () => void; onChanged: () => void }) {
  return (
    <Modal isOpen={school !== null} onClose={onClose} closeOnEscape ariaLabel="Media Library" style="w-full max-w-md">
      {school?.mediaLibrary && <Body key={school.code} school={school} media={school.mediaLibrary} onClose={onClose} onChanged={onChanged} />}
    </Modal>
  )
}
