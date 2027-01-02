'use client'

// The dialogs behind every list of notes and incidents (the Notes and
// incidents page, a student's Notes tab): writing one, reading one, settings.
// The list says which one is open; everything else is kept here.

import { useCallback, useEffect, useState } from 'react'
import { getNotesSetup } from '@/services/studentNotesService'
import type { NotesSetup, StudentNote } from '@/services/types/studentNotes'
import NoteFormModal, { type NoteStart } from './NoteFormModal'
import NoteModal from './NoteModal'
import NotesSettingsModal from './NotesSettingsModal'

/** The school's settings and roster for this, or null until they are known. */
export function useNotesSetup(): { setup: NotesSetup | null; failed: boolean; reload: () => void } {
  const [setup, setSetup] = useState<NotesSetup | null>(null)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)
  useEffect(() => {
    let cancelled = false
    getNotesSetup().then(
      (fresh) => !cancelled && (setSetup(fresh), setFailed(false)),
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [round])
  return { setup, failed, reload: useCallback(() => setRound((n) => n + 1), []) }
}

interface NotesDeskProps {
  setup: NotesSetup | null
  /** What is being written, or null. */
  start: NoteStart | null
  onStart: (start: NoteStart | null) => void
  /** Which one is open, or null. */
  openId: string | null
  onOpen: (noteId: string | null) => void
  /** The notes the list has, so the open one shows at once. */
  known: readonly StudentNote[]
  settingsOpen?: boolean
  onSettingsClose?: () => void
  onSetupChanged?: () => void
  /** Something was saved: the list reads again. */
  onChanged: () => void
}

export default function NotesDesk({ setup, start, onStart, openId, onOpen, known, settingsOpen = false, onSettingsClose, onSetupChanged, onChanged }: NotesDeskProps) {
  const [sharing, setSharing] = useState<string | null>(null)
  return (
    <>
      <NoteModal
        noteId={start ? null : openId}
        known={known.find((n) => n.noteId === openId)}
        sharing={sharing !== null && sharing === openId}
        onClose={() => onOpen(null)}
        onEdit={setup ? (note) => onStart({ note }) : undefined}
        onChanged={onChanged}
      />
      {setup && (
        <NoteFormModal
          start={start}
          setup={setup}
          onClose={() => onStart(null)}
          onSaved={(note, share) => {
            onStart(null)
            setSharing(share ? note.noteId : null)
            if (share) onOpen(note.noteId)
            onChanged()
          }}
        />
      )}
      {setup && onSettingsClose && <NotesSettingsModal open={settingsOpen} setup={setup} onClose={onSettingsClose} onChanged={() => onSetupChanged?.()} />}
    </>
  )
}
