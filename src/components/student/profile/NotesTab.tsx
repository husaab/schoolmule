'use client'

// A student's notes and incidents that this person may read, older school
// years included, and writing a new one about them.

import { useCallback, useEffect, useState } from 'react'
import { ExclamationTriangleIcon, PencilSquareIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import { Button } from '@/components/shared/modalKit'
import NoteRow from '@/components/studentNotes/NoteRow'
import type { NoteStart } from '@/components/studentNotes/NoteFormModal'
import NotesDesk, { useNotesSetup } from '@/components/studentNotes/NotesDesk'
import { getStudentNotes } from '@/services/studentNotesService'
import type { StudentNote } from '@/services/types/studentNotes'
import { Card, EmptyState } from './ui'

interface NotesTabProps {
  student: { studentId: string; name: string; grade: string | number | null }
}

export default function NotesTab({ student }: NotesTabProps) {
  const { studentId } = student
  const { setup, failed: setupFailed, reload: reloadSetup } = useNotesSetup()
  const [notes, setNotes] = useState<StudentNote[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)
  const reload = useCallback(() => setRound((n) => n + 1), [])
  useEffect(() => {
    let cancelled = false
    getStudentNotes(studentId).then(
      (fresh) => !cancelled && (setNotes(fresh), setFailed(false)),
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [studentId, round])

  const [start, setStart] = useState<NoteStart | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const about = { studentId, name: student.name, grade: student.grade === null ? null : String(student.grade) }

  const buttons = (
    <>
      <Button type="button" variant="secondary" disabled={!setup} onClick={() => setStart({ kind: 'incident', student: about })}>Report an incident</Button>
      <Button type="button" disabled={!setup} onClick={() => setStart({ kind: 'note', student: about })}>Write a note</Button>
    </>
  )

  return (
    <Card
      title="Notes and incidents"
      subtitle="For staff. Families never see this, only the words somebody writes for them."
      action={<div className="hidden gap-2 sm:flex">{buttons}</div>}
    >
      <div className="mb-4 flex flex-wrap gap-2 sm:hidden">{buttons}</div>
      {setupFailed && !setup && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900" role="status">
          Writing isn&apos;t possible right now.{' '}
          <button type="button" onClick={reloadSetup} className="cursor-pointer rounded font-medium underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">Try again</button>
        </p>
      )}
      {!notes && !failed ? (
        <div className="flex justify-center py-10"><Spinner size="lg" /></div>
      ) : !notes ? (
        <EmptyState icon={ExclamationTriangleIcon} title="The notes couldn't be loaded">
          <button type="button" onClick={reload} className="cursor-pointer font-medium text-accent hover:text-accent-strong">Try again</button>
        </EmptyState>
      ) : notes.length === 0 ? (
        <EmptyState icon={PencilSquareIcon} title="Nothing written yet">What you write here stays with the student from year to year.</EmptyState>
      ) : (
        <ul className="border-t border-line">{notes.map((n) => <NoteRow key={n.noteId} note={n} studentId={studentId} onOpen={(x) => setOpenId(x.noteId)} />)}</ul>
      )}
      <NotesDesk setup={setup} start={start} onStart={setStart} openId={openId} onOpen={setOpenId} known={notes ?? []} onChanged={reload} />
    </Card>
  )
}
