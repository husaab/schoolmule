'use client'

// "Fill from timetable": the published timetable's start and end times, to
// tick the ones that should ring. It copies them; the timetable never
// changes the bells afterwards.

import { useEffect, useState } from 'react'
import { TableCellsIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { addBellsFromTimetable, getBellSuggestions } from '@/services/bellService'
import { clock, plural } from '@/lib/bells/format'
import { DEFAULT_SOUND } from '@/lib/bells/sounds'
import type { BellSound, BellSuggestion } from '@/services/types/bells'
import { DayLetters, FormError, SoundFields, messageOf } from './parts'
import { useSoundPreview } from './useSoundPreview'

export default function TimetableModal({ sounds, onSaved, onClose }: {
  sounds: readonly BellSound[]
  onSaved: (message: string) => void
  onClose: () => void
}) {
  const [found, setFound] = useState<{ name: string; bells: BellSuggestion[] } | null>(null)
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set())
  const [sound, setSound] = useState<string>(DEFAULT_SOUND)
  const [ringSeconds, setRingSeconds] = useState<number | null>(5)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const preview = useSoundPreview(sounds)

  useEffect(() => {
    let gone = false
    getBellSuggestions().then(
      (answer) => {
        if (gone) return
        setFound(answer)
        setTicked(new Set(answer.bells.map((b) => b.timeMin)))
      },
      (err) => !gone && setError(messageOf(err)),
    )
    return () => { gone = true }
  }, [])

  const chosen = found?.bells.filter((b) => ticked.has(b.timeMin)) ?? []
  const all = found !== null && chosen.length === found.bells.length

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await addBellsFromTimetable({ bells: chosen, sound, ringSeconds })
      onSaved(`${plural(chosen.length, 'bell')} added`)
      onClose()
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} size="lg" closeOnEscape ariaLabel="Fill from timetable">
      <ModalHeader title="Fill from timetable" subtitle={found ? `Times in ${found.name} that have no bell yet` : 'Reading your timetable…'} icon={TableCellsIcon} />
      <ModalBody>
        {found && found.bells.length === 0 && <p className="text-sm text-slate-600">Every time in your timetable already has a bell.</p>}
        {found && found.bells.length > 0 && (
          <>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-medium text-slate-700">Tick the times that should ring</p>
                <button
                  type="button"
                  onClick={() => setTicked(all ? new Set() : new Set(found.bells.map((b) => b.timeMin)))}
                  className="cursor-pointer text-sm font-medium text-cyan-700 hover:text-cyan-800"
                >
                  {all ? 'Untick all' : 'Tick all'}
                </button>
              </div>
              <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
                {found.bells.map((b) => (
                  <li key={b.timeMin}>
                    <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        className="h-4 w-4 cursor-pointer rounded accent-teal-600"
                        checked={ticked.has(b.timeMin)}
                        onChange={(e) => {
                          const next = new Set(ticked)
                          if (e.target.checked) next.add(b.timeMin)
                          else next.delete(b.timeMin)
                          setTicked(next)
                        }}
                      />
                      <span className="w-20 shrink-0 text-sm font-semibold tabular-nums text-slate-900">{clock(b.timeMin)}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-slate-600">{b.label}</span>
                      <DayLetters days={b.days} />
                    </label>
                  </li>
                ))}
              </ul>
            </div>
            <SoundFields
              idPrefix="timetable" sound={sound} ringSeconds={ringSeconds} sounds={sounds} preview={preview}
              onChange={(c) => {
                if (c.sound !== undefined) setSound(c.sound)
                if (c.ringSeconds !== undefined) setRingSeconds(c.ringSeconds)
              }}
            />
            <p className="text-xs text-slate-500">You can change any of them afterwards. Nothing here changes your timetable.</p>
          </>
        )}
        <FormError>{error}</FormError>
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>{found?.bells.length === 0 ? 'Close' : 'Cancel'}</Button>
        {found?.bells.length !== 0 && (
          <Button loading={busy} disabled={chosen.length === 0} onClick={() => void save()}>
            {chosen.length === 0 ? 'Add bells' : `Add ${plural(chosen.length, 'bell')}`}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  )
}
