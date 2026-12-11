'use client'

// Adds a bell device (or gives one a new code), then waits for it to be
// typed on the tablet or computer by the speakers.

import { useEffect, useRef, useState } from 'react'
import { SpeakerWaveIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { createBellDevice, newBellDeviceCode } from '@/services/bellService'
import { BELL_TOKEN_KEY, pairBellDevice } from '@/services/bellDeviceService'
import { BELL_SCREEN_PATH } from '@/lib/authRouting'
import type { BellDevice, BellPairing } from '@/services/types/bells'
import { FormError, messageOf } from './parts'

const ASK_EVERY_MS = 3000

export default function AddDeviceModal({ device, reloadDevices, onPaired, onClose }: {
  /** The device that needs a new code. null: a new one. */
  device: BellDevice | null
  reloadDevices: () => Promise<BellDevice[] | null>
  onPaired: (name: string) => void
  onClose: () => void
}) {
  const [name, setName] = useState('Office tablet')
  const [pairing, setPairing] = useState<BellPairing | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ranOut, setRanOut] = useState(false)
  const started = useRef(false)

  const getCode = async () => {
    setBusy(true)
    setError('')
    setRanOut(false)
    try {
      const target = pairing?.device.id ?? device?.id
      setPairing(target ? await newBellDeviceCode(target) : await createBellDevice(name.trim()))
      void reloadDevices()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  // A device that is already on the list needs no name: straight to its code.
  useEffect(() => {
    if (!device || started.current) return
    started.current = true
    void getCode()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening
  }, [])

  // Closes by itself once the code has been used.
  useEffect(() => {
    if (!pairing) return
    const ends = new Date(pairing.expiresAt).getTime()
    const timer = setInterval(async () => {
      if (Date.now() > ends) setRanOut(true)
      const now = (await reloadDevices())?.find((d) => d.id === pairing.device.id)
      if (now?.paired && !now.codeWaiting) onPaired(now.name)
    }, ASK_EVERY_MS)
    return () => clearInterval(timer)
  }, [pairing, reloadDevices, onPaired])

  const pairHere = async () => {
    if (!pairing) return
    setBusy(true)
    try {
      const { token } = await pairBellDevice(pairing.pairingCode, 'web', 'web')
      localStorage.setItem(BELL_TOKEN_KEY, token)
      window.location.assign(BELL_SCREEN_PATH)
    } catch (err) {
      setError(messageOf(err))
      setBusy(false)
    }
  }

  const title = device ? `Connect ${device.name}` : 'Add a bell device'
  return (
    <Modal isOpen onClose={onClose} size="lg" closeOnEscape ariaLabel={title}>
      <form onSubmit={(e) => { e.preventDefault(); void getCode() }}>
        <ModalHeader title={title} subtitle="The tablet or computer you leave by your speakers." icon={SpeakerWaveIcon} />
        <ModalBody>
          {!pairing && !device && (
            <Field label="What do you call it?" htmlFor="device-name" hint="So you know which one it is if it stops.">
              <input id="device-name" autoFocus className={inputClass} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
            </Field>
          )}
          {!pairing && device && !error && <p className="text-sm text-slate-600">Getting a code…</p>}
          {pairing && (
            <>
              <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-700 marker:font-semibold marker:text-slate-400">
                <li>On the device by your speakers, open <strong className="whitespace-nowrap text-slate-900">schoolmule.ca/bell</strong>, or the SchoolMule app and then “School bell device” on the sign-in screen.</li>
                <li>Type this code:</li>
              </ol>
              <p aria-label="Code" className={`rounded-2xl border py-5 text-center font-mono text-4xl font-bold tracking-widest ${ranOut ? 'border-slate-200 bg-slate-50 text-slate-300 line-through' : 'border-teal-200 bg-teal-50 text-teal-900'}`}>
                {pairing.pairingCode}
              </p>
              {ranOut ? (
                <p className="text-sm text-slate-600">This code has run out. Get a new one below.</p>
              ) : (
                <p className="text-sm text-slate-500" aria-live="polite">Good for 10 minutes. This closes by itself once the device is connected.</p>
              )}
            </>
          )}
          <FormError>{error}</FormError>
        </ModalBody>
        <ModalFooter>
          {pairing && !ranOut && <Button type="button" variant="secondary" loading={busy} onClick={() => void pairHere()}>Use this computer instead</Button>}
          {pairing && ranOut && <Button type="submit" loading={busy}>Get a new code</Button>}
          {pairing && !ranOut && <Button type="button" onClick={onClose}>Done</Button>}
          {!pairing && <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>}
          {!pairing && (!device || error) && <Button type="submit" loading={busy} disabled={!device && !name.trim()}>Get a code</Button>}
        </ModalFooter>
      </form>
    </Modal>
  )
}
