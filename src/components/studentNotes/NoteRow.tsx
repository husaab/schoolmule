'use client'

// One note or incident in a list: who it is about, the start of what was
// written, when and by whom. The whole row opens it.

import { isShared, namesInWords, noteDay, noteTitle } from '@/lib/studentNotes'
import type { StudentNote } from '@/services/types/studentNotes'

export const StatusPill = ({ status }: { status: 'open' | 'closed' }) => (
  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${status === 'open' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>
    {status === 'open' ? 'Open' : 'Closed'}
  </span>
)

interface NoteRowProps {
  note: StudentNote
  /** On a student's own list: the others in it are named, not the student. */
  studentId?: string
  onOpen: (note: StudentNote) => void
}

export default function NoteRow({ note: n, studentId, onOpen }: NoteRowProps) {
  const others = n.students.filter((s) => s.studentId !== studentId).map((s) => s.name)
  const title = studentId ? noteTitle(n) : namesInWords(others)
  const beside = studentId ? others.length > 0 && n.students.length > others.length && `with ${namesInWords(others)}` : noteTitle(n)
  return (
    <li className="border-b border-line">
      <button
        type="button"
        onClick={() => onOpen(n)}
        className="flex w-full cursor-pointer items-start gap-4 py-3 text-left text-sm transition-colors hover:bg-side focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <span className="min-w-0 flex-1">
          <span className="block break-words">
            <span className="font-medium text-slate-900">{title}</span>
            {beside && <span className="text-slate-500"> · {beside}</span>}
          </span>
          <span className="mt-0.5 line-clamp-2 break-words text-slate-700">{n.body}</span>
          <span className="mt-0.5 block text-slate-500">
            {[noteDay(n.day), n.author.name, isShared(n) && 'Shared with family'].filter(Boolean).join(' · ')}
          </span>
        </span>
        {n.status && <StatusPill status={n.status} />}
      </button>
    </li>
  )
}
