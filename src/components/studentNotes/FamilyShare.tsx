'use client'

// What one child's family reads about a note or incident: its own words,
// written here. They never see the rest of the record.

import { useId, useState } from 'react'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import { Button, textareaClass } from '@/components/shared/modalKit'
import { MAX_FAMILY_TEXT, firstNameOf, sharedWords, toldWords } from '@/lib/studentNotes'
import { isApiError } from '@/services/apiClient'
import { shareWithFamily, stopSharing } from '@/services/studentNotesService'
import type { NoteStudent, StudentNote } from '@/services/types/studentNotes'
import { useNotificationStore } from '@/store/useNotificationStore'

const link = 'cursor-pointer rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'

interface FamilyShareProps {
  note: StudentNote
  student: NoteStudent
  /** Opens on the box to write in. */
  writing?: boolean
  onChanged: (note: StudentNote) => void
  /** Whether there are words in the box that aren't saved. */
  onDraft: (studentId: string, unsaved: boolean) => void
}

export default function FamilyShare({ note, student, writing = false, onChanged, onDraft }: FamilyShareProps) {
  const id = useId()
  const notify = useNotificationStore((s) => s.showNotification)
  const family = student.family
  const [text, setTyped] = useState<string | null>(writing && !family ? '' : null)
  const setText = (next: string | null) => {
    setTyped(next)
    onDraft(student.studentId, Boolean(next?.trim()) && next !== family?.text)
  }
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const first = firstNameOf(student.name)

  const save = async (confirmed = false) => {
    if (!text?.trim()) return setProblem('Write what the family will read.')
    setBusy(true)
    setProblem(null)
    try {
      const { note: saved, told } = await shareWithFamily(note.noteId, student.studentId, text, confirmed)
      notify(family ? 'Saved. The family sees the new words; nobody is emailed again.' : toldWords(first, told), 'success')
      setText(null)
      onChanged(saved)
    } catch (e) {
      if (isApiError(e) && e.code === 'NAMES_OTHERS') {
        setConfirm({ title: 'Name another student?', message: e.message, confirmLabel: 'Share it anyway', tone: 'warning', onConfirm: () => save(true) })
      } else setProblem(e instanceof Error ? e.message : 'That didn’t work. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const stop = () =>
    setConfirm({
      title: 'Stop sharing?',
      message: <><strong>{student.name}</strong>&apos;s family can no longer read this in SchoolMule.</>,
      consequences: ['An email that hasn’t gone yet is not sent.', 'An email that was sent stays with them.'],
      confirmLabel: 'Stop sharing',
      tone: 'warning',
      onConfirm: async () => {
        try {
          onChanged((await stopSharing(note.noteId, student.studentId)).note)
        } catch (e) {
          notify(e instanceof Error ? e.message : 'That didn’t work. Please try again.', 'error')
        }
      },
    })

  return (
    <li className="border-b border-line py-3 text-sm">
      <p className="font-medium text-slate-900">{student.name}&apos;s family</p>
      {text !== null ? (
        <div className="mt-2 space-y-2">
          <textarea
            id={`${id}-text`}
            autoFocus
            aria-label={`What ${first}'s family reads`}
            aria-describedby={`${id}-hint`}
            rows={4}
            maxLength={MAX_FAMILY_TEXT}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setProblem(null)
            }}
            className={textareaClass}
          />
          <p id={`${id}-hint`} className="text-slate-600">
            {family ? 'They see the new words on their Feedback page. Nobody is emailed again.' : 'They get these words by email and on their Feedback page, with your name. Nothing else here is shared.'}
          </p>
          {problem && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-rose-900">{problem}</p>}
          <div className="flex gap-2">
            <Button type="button" loading={busy} onClick={() => void save()}>{family ? 'Save' : 'Share with family'}</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => { setText(null); setProblem(null) }}>Cancel</Button>
          </div>
        </div>
      ) : family ? (
        <>
          <p className="mt-1 whitespace-pre-line break-words text-slate-700">“{family.text}”</p>
          <p className="mt-1 text-slate-500">{sharedWords(family)}</p>
          <p className="mt-1.5 flex gap-4">
            {note.canShare && <button type="button" onClick={() => setText(family.text)} className={link}>Change the words</button>}
            {note.canUnshare && <button type="button" onClick={stop} className={link}>Stop sharing</button>}
          </p>
        </>
      ) : (
        <p className="mt-0.5 flex flex-wrap items-center gap-x-4 text-slate-600">
          Not told.
          {note.canShare && <button type="button" onClick={() => setText('')} className={link}>Write to the family</button>}
        </p>
      )}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </li>
  )
}
