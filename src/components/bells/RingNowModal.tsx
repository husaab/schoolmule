'use client'

// Rings the bell now. Each device has 20 seconds to answer, and says so.

import { useEffect, useState } from 'react'
import { BellAlertIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { ringBellNow, stopBellNow } from '@/services/bellService'
import { ringOutcome } from '@/lib/bells/page'
import { DEFAULT_SOUND } from '@/lib/bells/sounds'
import type { BellDevice, BellRingSent, BellsPage } from '@/services/types/bells'
import { FormError, SoundFields, messageOf } from './parts'
import { useSoundPreview } from './useSoundPreview'

const ASK_EVERY_MS = 1500
const TONE = { good: 'text-emerald-700', bad: 'text-rose-700', warn: 'text-amber-700', neutral: 'text-slate-600' } as const

export default function RingNowModal({ page, reloadDevices, onClose }: {
  page: BellsPage
  reloadDevices: () => Promise<BellDevice[] | null>
  onClose: () => void
}) {
  const [sound, setSound] = useState<string>(page.bells[0]?.sound ?? DEFAULT_SOUND)
  const [ringSeconds, setRingSeconds] = useState<number | null>(page.bells[0]?.ringSeconds ?? 5)
  const [sent, setSent] = useState<BellRingSent | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const preview = useSoundPreview(page.sounds)

  const results = sent ? page.devices.filter((d) => sent.deviceIds.includes(d.id)).map((d) => ({ id: d.id, ...ringOutcome(d, sent.commandId) })) : []
  const waiting = results.some((r) => !r.done)
  const mayBeRinging = waiting || results.some((r) => r.tone === 'good')

  useEffect(() => {
    if (!sent) return
    void reloadDevices()
    const timer = setInterval(() => void reloadDevices(), ASK_EVERY_MS)
    return () => clearInterval(timer)
  }, [sent, reloadDevices])

  const send = async (kind: 'ring' | 'stop') => {
    setBusy(true)
    setError('')
    preview.stop()
    try {
      setSent(kind === 'ring' ? await ringBellNow({ sound, ringSeconds }) : await stopBellNow())
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} size="lg" closeOnEscape ariaLabel="Ring now">
      <ModalHeader title="Ring now" subtitle="Rings through your speakers straight away." icon={BellAlertIcon} />
      <ModalBody>
        {sent ? (
          <ul aria-live="polite" className="space-y-2">
            {results.map((r) => (
              <li key={r.id} className={`text-sm font-medium ${TONE[r.tone]}`}>{r.text}</li>
            ))}
          </ul>
        ) : (
          <SoundFields
            idPrefix="ring" sound={sound} ringSeconds={ringSeconds} sounds={page.sounds} preview={preview}
            onChange={(c) => {
              if (c.sound !== undefined) setSound(c.sound)
              if (c.ringSeconds !== undefined) setRingSeconds(c.ringSeconds)
            }}
          />
        )}
        <FormError>{error}</FormError>
      </ModalBody>
      <ModalFooter>
        {sent ? (
          <>
            {mayBeRinging && <Button variant="danger" loading={busy} onClick={() => void send('stop')}>Stop the bell</Button>}
            <Button variant="secondary" disabled={waiting} onClick={() => setSent(null)}>Ring again</Button>
            <Button onClick={onClose}>Done</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" loading={busy} onClick={() => void send('stop')}>Stop a ringing bell</Button>
            <Button loading={busy} onClick={() => void send('ring')}>Ring</Button>
          </>
        )}
      </ModalFooter>
    </Modal>
  )
}
