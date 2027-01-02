'use client'

// One note or incident in full: who was in it, what happened, what families
// were told, and what this person may do with it (the server says).

import { useEffect, useRef, useState } from 'react'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import EmptyState from '@/components/ui/EmptyState'
import { getGradeLabel, type GradeValue } from '@/lib/schoolUtils'
import { formatStamp } from '@/lib/studentProfile'
import { isShared, namesInWords, noteTitle, partLabel, whenAndWhere, whoSees } from '@/lib/studentNotes'
import { isApiError } from '@/services/apiClient'
import { closeIncident, getNote, removeNote, reopenIncident } from '@/services/studentNotesService'
import type { StudentNote } from '@/services/types/studentNotes'
import { useNotificationStore } from '@/store/useNotificationStore'
import FamilyShare from './FamilyShare'
import { leaveQuestion } from './NoteFormModal'
import { StatusPill } from './NoteRow'

interface NoteModalProps {
  /** The one that is open, or null. */
  noteId: string | null
  /** It as the list has it, shown until the server answers. */
  known?: StudentNote | null
  /** Opens on writing to the family. */
  sharing?: boolean
  onClose: () => void
  /** Left out while it can't be changed here (the form's lists aren't loaded). */
  onEdit?: (note: StudentNote) => void
  /** Something about it changed: the list behind reads again. */
  onChanged: () => void
}

const Part = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section>
    <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
    <div className="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{children}</div>
  </section>
)

function Body({ noteId, known, sharing = false, onClose, onEdit, onChanged, onDraft }: NoteModalProps & { noteId: string; onDraft: (studentId: string, unsaved: boolean) => void }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [note, setNote] = useState<StudentNote | null>(known ?? null)
  const [failure, setFailure] = useState<'gone' | 'error' | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    getNote(noteId).then(
      (fresh) => !cancelled && (setNote(fresh), setFailure(null)),
      (e) => !cancelled && setFailure(isApiError(e) && e.status === 404 ? 'gone' : 'error'),
    )
    return () => {
      cancelled = true
    }
  }, [noteId, attempt])

  if (failure === 'gone' || (!note && failure)) {
    return (
      <>
        <ModalHeader title="Note" />
        <ModalBody>
          <EmptyState
            icon={ExclamationTriangleIcon}
            title={failure === 'gone' ? 'You can’t open this' : 'This couldn’t be loaded'}
            description={failure === 'gone' ? 'It may have been removed, or it is only for the people who work with this student.' : 'Check your connection and try again.'}
            action={failure === 'error' ? <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button> : undefined}
          />
        </ModalBody>
      </>
    )
  }
  if (!note) return <div className="flex justify-center py-24"><Spinner size="lg" /></div>

  const incident = note.kind === 'incident'
  const changed = (next: StudentNote) => {
    setNote(next)
    onChanged()
  }
  const setStatus = async () => {
    setBusy(true)
    try {
      const next = note.status === 'open' ? await closeIncident(note.noteId) : await reopenIncident(note.noteId)
      notify(next.status === 'closed' ? 'The incident is closed.' : 'The incident is open again.', 'success')
      changed(next)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That didn’t work. Please try again.', 'error')
    } finally {
      setBusy(false)
    }
  }
  const remove = () =>
    setConfirm({
      title: incident ? 'Remove this incident?' : 'Remove this note?',
      message: <>About <strong>{namesInWords(note.students.map((s) => s.name))}</strong>. It goes from every list.</>,
      consequences: isShared(note) ? ['What was shared with families goes from their pages too.'] : undefined,
      confirmLabel: 'Remove',
      onConfirm: async () => {
        try {
          await removeNote(note.noteId)
          notify(incident ? 'The incident was removed.' : 'The note was removed.', 'success')
          onChanged()
          onClose()
        } catch (e) {
          notify(e instanceof Error ? e.message : 'That didn’t work. Please try again.', 'error')
        }
      },
    })

  return (
    <>
      <ModalHeader title={noteTitle(note)} subtitle={<span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">{whenAndWhere(note)}{note.status && <StatusPill status={note.status} />}</span>} />
      <ModalBody>
        <ul className="border-t border-line" aria-label="Students">
          {note.students.map((s) => (
            <li key={s.studentId} className="flex flex-wrap items-baseline gap-x-2 border-b border-line py-2 text-sm">
              <span className="font-medium text-slate-900">{s.name}</span>
              {s.grade !== null && <span className="text-slate-500">Grade {getGradeLabel(s.grade as GradeValue)}</span>}
              {s.part && <span className="ml-auto text-slate-700">{partLabel(s.part)}</span>}
            </li>
          ))}
        </ul>
        {incident ? <Part title="What happened">{note.body}</Part> : <p className="whitespace-pre-line break-words text-sm text-slate-900">{note.body}</p>}
        {note.actionTaken && <Part title="What was done">{note.actionTaken}</Part>}
        {(note.canShare || isShared(note)) && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Families</h3>
            <ul className="border-t border-line">
              {note.students.map((s, i) => <FamilyShare key={s.studentId} note={note} student={s} writing={sharing && i === 0} onChanged={changed} onDraft={onDraft} />)}
            </ul>
          </section>
        )}
        <p className="text-sm text-slate-500">
          Written by {note.author.name}, {formatStamp(note.createdAt)}{note.updatedAt > note.createdAt && `, changed ${formatStamp(note.updatedAt)}`}.
          {note.closedAt && ` Closed ${formatStamp(note.closedAt)}${note.closedBy ? ` by ${note.closedBy}` : ''}.`}
          <span className="block">{whoSees(note.teachersSee, note.students.length > 1)}</span>
        </p>
      </ModalBody>
      {(note.canChange || note.canClose) && (
        <ModalFooter>
          {note.canChange && <Button type="button" variant="secondary" disabled={busy} onClick={remove} className="mr-auto">Remove</Button>}
          {note.canChange && onEdit && <Button type="button" variant="secondary" disabled={busy} onClick={() => onEdit(note)}>Change</Button>}
          {note.canClose && <Button type="button" variant={note.status === 'open' ? 'primary' : 'secondary'} loading={busy} onClick={() => void setStatus()}>{note.status === 'open' ? 'Close incident' : 'Reopen'}</Button>}
        </ModalFooter>
      )}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}

export default function NoteModal(props: NoteModalProps) {
  const { noteId, onClose, onEdit } = props
  // Whose families are being written to: those words are not lost to a press beside the window.
  const drafts = useRef(new Set<string>())
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  const go = (then: () => void) => {
    drafts.current.clear()
    then()
  }
  const leave = (then: () => void) => (drafts.current.size > 0 ? setConfirm(leaveQuestion(() => go(then))) : then())
  return (
    <>
      <Modal isOpen={noteId !== null} onClose={() => leave(onClose)} size="lg" closeOnEscape ariaLabel="Note">
        {noteId && (
          <Body
            key={noteId}
            {...props}
            noteId={noteId}
            onClose={() => go(onClose)}
            onEdit={onEdit && ((note) => leave(() => onEdit(note)))}
            onDraft={(studentId, unsaved) => void (unsaved ? drafts.current.add(studentId) : drafts.current.delete(studentId))}
          />
        )}
      </Modal>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </>
  )
}
