'use client'

// One starter, looked over before it is used: what the school should know
// about it, then the form as a family will see it. "Use this form" is the
// only thing that saves.

import { useMemo, useState } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { questionCount, starterFields } from '@/lib/formStart'
import type { FormStarter } from '@/services/types/registration'
import { useUserStore } from '@/store/useUserStore'
import StarterPreview from './StarterPreview'

interface Props {
  starter: FormStarter | null
  onClose: () => void
  /** Saves it (or fills in the form that is open). Rejects with what to say. */
  onUse: (starter: FormStarter) => Promise<void>
}

export default function StarterModal({ starter, onClose, onUse }: Props) {
  // Kept while the window fades out.
  const [shown, setShown] = useState(starter)
  if (starter && starter !== shown) setShown(starter)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const schoolName = useUserStore((s) => s.user?.schoolName ?? '')
  const fields = useMemo(() => (shown ? starterFields(shown, () => crypto.randomUUID()) : []), [shown])

  const close = () => {
    if (busy) return
    setProblem(null)
    onClose()
  }
  const use = async () => {
    if (!shown) return
    setBusy(true)
    setProblem(null)
    try {
      await onUse(shown)
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'The form couldn’t be made. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal isOpen={Boolean(starter)} onClose={close} closeOnEscape size="2xl" maxHeightClass="max-h-[100dvh] sm:max-h-[88vh]" fullScreenOnMobile ariaLabel={shown?.name ?? 'A form to start from'}>
      {shown && (
        <>
          <ModalHeader title={shown.name} subtitle={`${questionCount(shown.fields.length)}${shown.basedOn ? ` · from our ${shown.basedOn} form` : ''}`} />
          <ModalBody>
            <div className="rounded-xl bg-fill px-4 py-3 text-sm text-slate-700">
              <p className="font-medium text-slate-900">Read this before you use it</p>
              <p className="mt-1">{shown.readFirst}</p>
            </div>
            {(shown.checks?.length ?? 0) > 0 && (
              <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-500" aria-hidden="true" />
                <ul className="space-y-1">{shown.checks?.map((c) => <li key={c}>{c}</li>)}</ul>
              </div>
            )}
            <p className="text-sm text-slate-600">This is what families will see. Try it out; nothing you type here is sent.</p>
            <StarterPreview key={shown.key + shown.title} starter={shown} fields={fields} schoolName={schoolName} />
          </ModalBody>
          <ModalFooter>
            {problem && <p role="alert" className="mr-auto text-sm text-rose-600">{problem}</p>}
            <Button variant="secondary" onClick={close} disabled={busy}>Back</Button>
            <Button onClick={() => void use()} loading={busy}>Use this form</Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  )
}
