'use client'

// What an admin corrects on "What we found": it shows at once and saves by
// itself after a pause (hooks/useDebouncedSave), one line of saves for the
// whole import. The server's answer brings what only it can know: another
// kind's columns, the values in a column that now goes to Grade.

import { useRef, type Dispatch, type SetStateAction } from 'react'
import { useDebouncedSave } from '@/hooks/useDebouncedSave'
import { PartialDebouncedSaveError } from '@/lib/debouncedSaver'
import { failureText, mergePatches, startsOver, withPatch, type SheetPatches } from '@/lib/listImport'
import { isApiError } from '@/services/apiClient'
import { getBatch, updateSheet } from '@/services/listImportService'
import type { ImportBatch, ImportSheet, SheetPatch } from '@/services/types/listImport'
import { useNotificationStore } from '@/store/useNotificationStore'

const NOT_SAVED = "Your change didn't save."

/** The server won't have this change, however often it is sent. */
const isRefusal = (err: unknown): boolean => isApiError(err) && err.status >= 400 && err.status < 500 && ![401, 408, 429].includes(err.status)

export function useSheetEdits(batchId: string, setBatch: Dispatch<SetStateAction<ImportBatch | null>>) {
  const notify = useNotificationStore((s) => s.showNotification)
  // How often each sheet was changed: an answer to an older change must not undo a newer one.
  const changes = useRef<Record<string, number>>({})

  const setSheet = (sheetId: string, next: (sheet: ImportSheet) => ImportSheet) =>
    setBatch((b) => b && { ...b, sheets: b.sheets.map((s) => (s.sheetId === sheetId ? next(s) : s)) })

  const saver = useDebouncedSave<SheetPatches>({
    merge: mergePatches,
    save: async (patches, { keepalive }) => {
      const unsaved: SheetPatches = {}
      let why = ''
      for (const [sheetId, patch] of Object.entries(patches)) {
        const at = changes.current[sheetId]
        try {
          const { sheets } = await updateSheet(batchId, sheetId, patch, { keepalive })
          const saved = sheets.find((s) => s.sheetId === sheetId)
          if (saved && changes.current[sheetId] === at) setSheet(sheetId, () => saved)
        } catch (err) {
          // Refused: show the import as the server has it rather than a change it won't take.
          const fresh = isRefusal(err) ? await getBatch(batchId).catch(() => null) : null
          if (fresh) {
            setBatch(fresh)
            notify(failureText(err, NOT_SAVED), 'error')
          } else {
            unsaved[sheetId] = patch
            why = failureText(err, NOT_SAVED)
          }
        }
      }
      if (why) throw new PartialDebouncedSaveError(unsaved, why)
    },
  })

  const change = (sheetId: string, patch: SheetPatch) => {
    changes.current[sheetId] = (changes.current[sheetId] ?? 0) + 1
    setSheet(sheetId, (sheet) => withPatch(sheet, patch))
    saver.schedule({ [sheetId]: patch })
    // Its columns are the server's to work out: don't wait for a pause.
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
    /** The sheet's columns are being worked out again. */
    startingOver: (sheetId: string) => startsOver(unsaved?.[sheetId]),
  }
}

export type SheetEdits = ReturnType<typeof useSheetEdits>
