// Asking before an import is undone, or its files are thrown away. Both pages
// ask the same thing (components/finance/ConfirmActionModal shows it, and says
// a failure as a toast when it was closed meanwhile).

import type { ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import { failureText, importTime, listCounts, summaryLine } from '@/lib/listImport'
import { endedBy } from '@/lib/listImportSaves'
import { deleteBatch, getBatch, undoBatch } from '@/services/listImportService'
import type { ImportListItem, UndoneResult } from '@/services/types/listImport'

/** How an undo went. `undone: false`: nothing could be taken back, and the import stays as it is. */
export interface UndoOutcome {
  undone: boolean
  /** Null when all that is known is that it was undone. */
  result: UndoneResult | null
}

/** Undoes it. The answer can be lost on the way, so a failure is looked into. */
async function undo(batchId: string): Promise<UndoOutcome> {
  try {
    const { status, ...result } = await undoBatch(batchId)
    return { undone: status === 'undone', result }
  } catch (err) {
    const now = await getBatch(batchId).catch(() => null)
    if (now?.status === 'undone') return { undone: true, result: now.undone ?? null }
    throw new Error(now
      ? failureText(err, "The import couldn't be undone. Nothing was changed. Try again in a minute.")
      : "We lost the connection, so we can't tell if the import was undone. Refresh the page to see.")
  }
}

export function undoRequest(item: ImportListItem, onDone: (outcome: UndoOutcome) => void): ConfirmRequest {
  const made = summaryLine(listCounts(item))
  return {
    title: 'Undo this import?',
    subtitle: item.appliedAt ? `Brought in ${importTime(item.appliedAt)}` : undefined,
    message: made ? `This takes out what it added: ${made}.` : 'This takes out what it added.',
    consequences: {
      title: 'What happens',
      items: [
        'Blanks it filled in on students who were already here are blank again',
        'Anything someone has changed or added to since is kept, and we show you what',
        'You can bring the same files in again afterwards',
      ],
    },
    confirmLabel: 'Undo this import',
    onConfirm: async () => onDone(await undo(item.batchId)),
  }
}

export function discardRequest(item: ImportListItem, onDiscarded: () => void): ConfirmRequest {
  return {
    title: 'Throw these files away?',
    message: 'Nothing from them was brought in, so nothing at your school changes. To use them later, drop them in again.',
    confirmLabel: 'Throw away',
    onConfirm: async () => {
      try {
        await deleteBatch(item.batchId)
      } catch (err) {
        // Someone else threw it away first.
        if (!endedBy(err)) throw new Error(failureText(err, "The files couldn't be thrown away. Try again in a minute."))
      }
      onDiscarded()
    },
  }
}
