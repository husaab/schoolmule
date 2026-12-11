'use client'

// Add, edit or copy a bell.

import { useState } from 'react'
import { BellAlertIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { createBell, updateBell } from '@/services/bellService'
import { fromInputTime, toInputTime } from '@/lib/bells/format'
import { DEFAULT_SOUND } from '@/lib/bells/sounds'
import type { Bell, BellSound } from '@/services/types/bells'
import { DayPicker, FormError, SoundFields, messageOf } from './parts'
import { useSoundPreview } from './useSoundPreview'

export default function BellModal({ bell, copy, sounds, onSaved, onClose }: {
  /** The bell to change, or to copy. null: a new one. */
  bell: Bell | null
  copy?: boolean
  sounds: readonly BellSound[]
  onSaved: (message: string) => void
  onClose: () => void
}) {
  const editing = bell && !copy
  const [time, setTime] = useState(bell ? toInputTime(bell.timeMin) : '')
  const [label, setLabel] = useState(bell?.label ?? '')
  const [days, setDays] = useState<number[]>(bell?.days ?? [1, 2, 3, 4, 5])
  const [sound, setSound] = useState(bell?.sound ?? DEFAULT_SOUND)
  const [ringSeconds, setRingSeconds] = useState<number | null>(bell ? bell.ringSeconds : 5)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const preview = useSoundPreview(sounds)

  const save = async () => {
    const timeMin = fromInputTime(time)
    if (timeMin === null) return setError('Choose a time for the bell.')
    if (days.length === 0) return setError('Choose at least one day.')
    setBusy(true)
    setError('')
    try {
      const input = { timeMin, label: label.trim(), days, sound, ringSeconds }
      if (editing) await updateBell(bell.id, input)
      else await createBell(input)
      onSaved(editing ? 'Bell saved' : 'Bell added')
      onClose()
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  const title = editing ? 'Edit bell' : 'Add a bell'
  return (
    <Modal isOpen onClose={onClose} size="lg" closeOnEscape ariaLabel={title}>
      <form onSubmit={(e) => { e.preventDefault(); void save() }}>
        <ModalHeader title={title} icon={BellAlertIcon} />
        <ModalBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_1fr]">
            <Field label="Time" htmlFor="bell-time" required>
              <input id="bell-time" type="time" autoFocus={!editing} className={`${inputClass} tabular-nums`} value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
            <Field label="Label" htmlFor="bell-label">
              <input id="bell-label" className={inputClass} value={label} maxLength={60} placeholder="Recess (optional)" onChange={(e) => setLabel(e.target.value)} />
            </Field>
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">Days</p>
            <DayPicker days={days} onChange={setDays} />
          </div>
          <SoundFields
            idPrefix="bell" sound={sound} ringSeconds={ringSeconds} sounds={sounds} preview={preview}
            onChange={(c) => {
              if (c.sound !== undefined) setSound(c.sound)
              if (c.ringSeconds !== undefined) setRingSeconds(c.ringSeconds)
            }}
          />
          <FormError>{error}</FormError>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy}>{editing ? 'Save' : 'Add bell'}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
