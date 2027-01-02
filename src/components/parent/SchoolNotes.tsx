'use client'

// Notes the school wrote to this family about a child, at the top of Feedback.
// "Got it" tells the school that the words were read.

import { useEffect, useRef, useState } from 'react'
import PageSection from '@/components/shell/PageSection'
import { useSchoolNotes } from '@/hooks/useSchoolNotes'
import { noteDay, readWords, unreadNotes } from '@/lib/studentNotes'
import { markSchoolNoteSeen } from '@/services/studentNotesService'
import type { SchoolNote } from '@/services/types/studentNotes'
import { useNotificationStore } from '@/store/useNotificationStore'

/** So many at first; older ones on request. */
const SHOWN = 5

/** `openId`: the one an email or the home page's line led to, brought into view. */
export default function SchoolNotes({ openId }: { openId: string | null }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const { notes, failed, reload } = useSchoolNotes()
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const opened = useRef<HTMLLIElement>(null)
  const ready = notes !== null
  useEffect(() => {
    if (ready && openId) opened.current?.scrollIntoView({ block: 'center' })
  }, [ready, openId])

  if (failed && !notes) {
    return (
      <p className="mb-6 text-sm text-slate-600" role="status">
        Notes from the school couldn&apos;t be loaded.{' '}
        <button type="button" onClick={reload} className="cursor-pointer rounded font-medium text-amber-800 underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">Try again</button>
      </p>
    )
  }
  if (!notes?.length) return null

  const gotIt = async (n: SchoolNote) => {
    setBusy(n.noteId + n.rowId)
    try {
      await markSchoolNoteSeen(n)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That didn’t work. Please try again.', 'error')
    } finally {
      // After a refusal too: the school may have changed the words.
      reload()
      setBusy(null)
    }
  }
  const unread = unreadNotes(notes).length
  const shown = all || (openId && notes.findIndex((n) => n.noteId === openId) >= SHOWN) ? notes : notes.slice(0, SHOWN)
  return (
    <PageSection title="Notes from the school" meta={unread > 0 ? `${unread} new` : undefined} className="mb-8">
      <ul className="border-t border-line">
        {shown.map((n) => (
          <li key={n.noteId + n.rowId} ref={n.noteId === openId ? opened : undefined} className="border-b border-line py-3.5 text-sm">
            <p>
              <span className="font-medium text-slate-900">{n.childName}</span>
              <span className="text-slate-500"> · {noteDay(n.day)}{n.from && ` · From ${n.from}`}</span>
            </p>
            <p className="mt-1 max-w-[68ch] whitespace-pre-line break-words text-slate-800">{n.text}</p>
            {n.seenAt ? (
              <p className="mt-1.5 text-slate-500">{readWords(n)}</p>
            ) : (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void gotIt(n)}
                aria-label={`Got it: the note about ${n.childName} from ${noteDay(n.day)}`}
                className="mt-2 inline-flex h-10 cursor-pointer items-center rounded-lg bg-amber-100 px-4 font-medium text-amber-900 transition-colors hover:bg-amber-200 disabled:cursor-wait disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 lg:h-9"
              >
                Got it
              </button>
            )}
          </li>
        ))}
      </ul>
      {shown.length < notes.length && (
        <button type="button" onClick={() => setAll(true)} className="mt-2 h-10 cursor-pointer rounded text-sm font-medium text-amber-800 hover:text-amber-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
          Show {notes.length - shown.length} older
        </button>
      )}
    </PageSection>
  )
}
