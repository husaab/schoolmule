// src/components/observe/schools/SchoolStatusModal.tsx
// Observe → Schools → Suspend / Resume. Suspending asks for a reason; a
// suspended school shows since when and why, and its note can be changed or
// the school resumed.
'use client'

import { useState } from 'react'
import { PauseCircleIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import {
  Button, ConfirmBody, Field, ModalBody, ModalFooter, ModalHeader, RecordFacts, textareaClass,
} from '@/components/shared/modalKit'
import { fmtDateTime } from '@/components/observe/format'
import { resumeSchool, suspendSchool } from '@/services/observeSchoolsService'
import type { ObserveSchool } from '@/services/types/observeSchools'
import { useNotificationStore } from '@/store/useNotificationStore'

const REASON_MAX = 500

function Body({ school, onClose, onChanged }: { school: ObserveSchool; onClose: () => void; onChanged: () => void }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const suspended = school.status === 'suspended'
  const [reason, setReason] = useState(school.suspendedReason ?? '')
  const [saving, setSaving] = useState<'reason' | 'resume' | null>(null)
  const note = reason.trim()

  const run = async (what: 'reason' | 'resume', call: () => Promise<unknown>, done: string) => {
    setSaving(what)
    try {
      await call()
      notify(done, 'success')
      onChanged()
      onClose()
    } catch (err) {
      notify(err instanceof Error && err.message ? err.message : "It couldn't be saved. Try again.", 'error')
      setSaving(null)
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (note) void run('reason', () => suspendSchool(school.code, note), suspended ? 'Reason saved' : `${school.name} is suspended`)
      }}
    >
      <ModalHeader title={suspended ? `${school.name} is suspended` : `Suspend ${school.name}?`} icon={PauseCircleIcon} tone="warning" />
      <ModalBody>
        {suspended ? (
          <>
            <RecordFacts facts={[{ label: 'Since', value: fmtDateTime(school.suspendedAt) }, { label: 'Code', value: school.code }]} />
            <ConfirmBody>Resuming lets everyone sign in again, puts the school back in search and sends the emails that waited.</ConfirmBody>
          </>
        ) : (
          <ConfirmBody
            tone="warning"
            consequences={{
              title: 'Until you resume it',
              items: [
                'Nobody at the school can sign in or use SchoolMule',
                'Its sign-up page is closed and it leaves search',
                'Its emails wait, and go out when it resumes',
              ],
            }}
          >
            Nothing is deleted, and you can resume the school at any time.
          </ConfirmBody>
        )}
        <Field label="Reason" htmlFor="suspend-reason" required hint="A note for you. The school doesn't see it.">
          <textarea
            id="suspend-reason"
            rows={3}
            maxLength={REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={textareaClass}
          />
        </Field>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>{suspended ? 'Close' : 'Cancel'}</Button>
        {suspended ? (
          <>
            <Button type="submit" variant="secondary" loading={saving === 'reason'} disabled={!note || note === school.suspendedReason || saving !== null}>Save reason</Button>
            <Button
              type="button"
              loading={saving === 'resume'}
              disabled={saving !== null}
              onClick={() => void run('resume', () => resumeSchool(school.code), `${school.name} is active again`)}
            >
              Resume school
            </Button>
          </>
        ) : (
          <Button type="submit" variant="danger" loading={saving !== null} disabled={!note}>Suspend school</Button>
        )}
      </ModalFooter>
    </form>
  )
}

export default function SchoolStatusModal({ school, onClose, onChanged }: { school: ObserveSchool | null; onClose: () => void; onChanged: () => void }) {
  return (
    <Modal isOpen={school !== null} onClose={onClose} closeOnEscape ariaLabel={school?.status === 'suspended' ? 'Suspended school' : 'Suspend school'} style="w-full max-w-lg">
      {school && <Body key={school.code} school={school} onClose={onClose} onChanged={onChanged} />}
    </Modal>
  )
}
