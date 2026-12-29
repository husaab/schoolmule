'use client'

// What an admin corrects on "What we found": it shows at once and saves by
// itself after a pause (hooks/useDebouncedSave), one line of saves for the
// whole import. What is sent, and what an answer may do, is lib/listImportSaves.

import { useRef } from 'react'
import { useDebouncedSave } from '@/hooks/useDebouncedSave'
import { PartialDebouncedSaveError } from '@/lib/debouncedSaver'
import { withPatch } from '@/lib/listImport'
import { isStartingOver, mergePatches, saveSheets, startsOver, type Ended, type SheetPatches } from '@/lib/listImportSaves'
import { getBatch, updateSheet } from '@/services/listImportService'
import type { ImportBatch, ImportSheet, SheetPatch } from '@/services/types/listImport'
import { useNotificationStore } from '@/store/useNotificationStore'

interface Page {
  batchId: string
  showBatch: (next: (batch: ImportBatch) => ImportBatch) => void
  /** There is nothing left to save to. */
  onEnded: (how: Ended) => void
}

export function useSheetEdits({ batchId, showBatch, onEnded }: Page) {
  const notify = useNotificationStore((s) => s.showNotification)
  // How often each sheet was changed: an answer to an older change must not undo a newer one.
  const changes = useRef<Record<string, number>>({})
  const refusals = useRef(0)

  const showSheet = (sheetId: string, next: (sheet: ImportSheet) => ImportSheet) =>
    showBatch((b) => ({ ...b, sheets: b.sheets.map((s) => (s.sheetId === sheetId ? next(s) : s)) }))

  const saver = useDebouncedSave<SheetPatches>({
    merge: mergePatches,
    save: async (patches, { keepalive }) => {
      const { unsaved, why, refused, ended } = await saveSheets(patches, {
        updateSheet: (sheetId, patch) => updateSheet(batchId, sheetId, patch, { keepalive }),
        getBatch: () => getBatch(batchId),
        changesOf: (sheetId) => changes.current[sheetId] ?? 0,
        showSheet: (sheet) => showSheet(sheet.sheetId, () => sheet),
        showBatch: (batch) => showBatch(() => batch),
      })
      if (ended) return onEnded(ended)
      if (refused) {
        refusals.current += 1
        notify(refused, 'error')
      }
      if (unsaved && why) throw new PartialDebouncedSaveError(unsaved, why)
    },
  })

  const change = (sheetId: string, patch: SheetPatch) => {
    changes.current[sheetId] = (changes.current[sheetId] ?? 0) + 1
    showSheet(sheetId, (sheet) => withPatch(sheet, patch))
    saver.schedule({ [sheetId]: [patch] })
    // Its columns are the server's to work out: don't wait for a pause. Anything still waiting goes before it.
    if (startsOver(patch)) void saver.flush()
  }

  const unsaved = saver.peek()
  return {
    change,
    status: saver.status,
    retry: saver.retry,
    flush: saver.flush,
    cancel: saver.cancel,
    hasFailures: saver.hasFailures,
    refusals: () => refusals.current,
    /** The sheet's columns are being worked out again. */
    startingOver: (sheetId: string) => isStartingOver(unsaved?.[sheetId]),
  }
}

export type SheetEdits = ReturnType<typeof useSheetEdits>
