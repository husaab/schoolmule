'use client'

// A published form, ready to hand out: its link, a QR code and a note to send
// with it, by email or as an announcement. Opens right after Publish, and from
// Share on the form and in the list.

import { useEffect, useState } from 'react'
import { ArrowDownTrayIcon, MegaphoneIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader, textareaClass } from '@/components/shared/modalKit'
import { CopyButton, LinkField } from '@/components/shop/CopyLink'
import { downloadQr, qrImageSrc } from '@/components/shop/ShopQr'
import AnnouncementComposerModal from '@/components/announcements/AnnouncementComposerModal'
import { getFormShare } from '@/services/registrationService'
import type { FormShare } from '@/services/types/registration'

interface Props {
  /** The form to hand out; null while closed. */
  formId: string | null
  /** It was published a moment ago. */
  justPublished?: boolean
  onClose: () => void
}

export default function ShareFormModal({ formId, justPublished = false, onClose }: Props) {
  // Kept while the window fades out.
  const [shown, setShown] = useState({ formId, justPublished })
  if (formId && (formId !== shown.formId || justPublished !== shown.justPublished)) setShown({ formId, justPublished })
  return (
    <Modal isOpen={Boolean(formId)} onClose={onClose} closeOnEscape size="xl" fullScreenOnMobile maxHeightClass="max-h-[100dvh] sm:max-h-[88vh]" ariaLabel="Share this form">
      {shown.formId && <ShareForm key={shown.formId} formId={shown.formId} justPublished={shown.justPublished} onClose={onClose} />}
    </Modal>
  )
}

function ShareForm({ formId, justPublished, onClose }: { formId: string; justPublished: boolean; onClose: () => void }) {
  const [share, setShare] = useState<FormShare | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [tries, setTries] = useState(0)
  const [note, setNote] = useState('')
  const [announcing, setAnnouncing] = useState(false)

  useEffect(() => {
    let current = true
    getFormShare(formId).then(
      (answer) => {
        if (!current) return
        setShare(answer)
        setNote(answer.note)
      },
      (err) => { if (current) setProblem(err instanceof Error ? err.message : 'The link didn’t load. Try again.') },
    )
    return () => { current = false }
  }, [formId, tries])

  return (
    <>
      <ModalHeader title={justPublished ? 'Your form is live' : 'Share this form'} subtitle={share?.title} />
      <ModalBody>
        {problem ? (
          <p role="alert" className="text-sm text-slate-700">
            {problem}{' '}
            <button type="button" onClick={() => { setProblem(null); setTries((n) => n + 1) }} className="cursor-pointer font-medium text-accent hover:text-accent-strong">Try again</button>
          </p>
        ) : !share ? (
          <div className="space-y-4" aria-busy="true">
            <div className="h-11 rounded-xl bg-fill motion-safe:animate-pulse" />
            <div className="h-32 rounded-xl bg-fill motion-safe:animate-pulse" />
          </div>
        ) : (
          <>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Link</h3>
              <LinkField path={share.path} viewLabel="Open form" ariaLabel="Link to the form" stacked />
              <p className="text-sm text-slate-500">Anyone with the link can fill it in. Families don’t need an account.</p>
            </section>
            <section className="space-y-2">
              <label htmlFor="share-note" className="block text-sm font-semibold text-slate-900">A note to send with it</label>
              <textarea id="share-note" rows={7} className={textareaClass} value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                <CopyButton text={note} label="Copy note" />
                <Button variant="secondary" onClick={() => setAnnouncing(true)}>
                  <MegaphoneIcon className="h-4 w-4" aria-hidden="true" />Write an announcement
                </Button>
              </div>
            </section>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">QR code</h3>
              <div className="flex items-center gap-4">
                <div className="h-28 w-28 shrink-0 rounded-xl border border-line bg-white p-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element -- an SVG the server drew, shown as an image */}
                  <img src={qrImageSrc(share.svg)} alt={`QR code for ${share.title}`} className="h-full w-full" />
                </div>
                <div className="space-y-2.5">
                  <p className="text-sm text-slate-600">For a paper newsletter or the front desk. A phone’s camera opens the form.</p>
                  <Button variant="secondary" onClick={() => downloadQr(share, share.title)}>
                    <ArrowDownTrayIcon className="h-4 w-4" aria-hidden="true" />Download QR code
                  </Button>
                </div>
              </div>
            </section>
          </>
        )}
      </ModalBody>
      <ModalFooter><Button onClick={onClose}>Done</Button></ModalFooter>
      {share && (
        <AnnouncementComposerModal
          isOpen={announcing}
          onClose={() => setAnnouncing(false)}
          tone="staff"
          mode="create"
          presetTitle={share.title}
          presetBody={note}
          onSaved={() => setAnnouncing(false)}
        />
      )}
    </>
  )
}
