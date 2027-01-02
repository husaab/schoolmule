'use client'
// The shell of every dialog that changes a student's record: a title, its
// fields, and one save whose refusal is shown in the server's own words.

import { useState, type FormEvent, type ReactNode } from 'react'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import type { HighSchoolRecord } from '@/services/types/highSchool'
import { wordsOf } from '../words'

interface RecordDialogProps {
  title: string
  subtitle?: string
  size?: 'md' | 'lg'
  saveLabel?: string
  /** Why it can't be saved yet. */
  problem?: string | null
  onSave: () => Promise<HighSchoolRecord>
  onSaved: (record: HighSchoolRecord) => void
  onClose: () => void
  children: ReactNode
}

export default function RecordDialog({ title, subtitle, size = 'md', saveLabel = 'Save', problem, onSave, onSaved, onClose, children }: RecordDialogProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (problem) return
    setBusy(true)
    setError(null)
    try {
      onSaved(await onSave())
    } catch (err) {
      setError(wordsOf(err, "That couldn't be saved. Try again."))
      setBusy(false)
    }
  }
  return (
    <Modal isOpen onClose={onClose} size={size}>
      <form onSubmit={save}>
        <ModalHeader title={title} subtitle={subtitle} />
        <ModalBody>
          {children}
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{error}</p>}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={Boolean(problem)} title={problem ?? undefined}>{saveLabel}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
