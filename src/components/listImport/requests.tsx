// Asking before an import is undone, or its files are thrown away. Both pages
// ask the same thing (components/finance/ConfirmActionModal shows it).

import type { ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import { failureText, importTime, listCounts, summaryLine } from '@/lib/listImport'
import { deleteBatch, undoBatch } from '@/services/listImportService'
import type { ImportListItem, ImportUndone } from '@/services/types/listImport'

/** A refusal in words the dialog can show. */
const orSay = (fallback: string) => (err: unknown): never => {
  throw new Error(failureText(err, fallback))
}

export function undoRequest(item: ImportListItem, onUndone: (undone: ImportUndone) => void): ConfirmRequest {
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
    onConfirm: async () => onUndone(await undoBatch(item.batchId).catch(orSay("The import couldn't be undone. Nothing was changed. Try again in a minute."))),
  }
}

export function discardRequest(item: ImportListItem, onDiscarded: () => void): ConfirmRequest {
  return {
    title: 'Throw these files away?',
    message: 'Nothing from them was brought in, so nothing at your school changes. To use them later, drop them in again.',
    confirmLabel: 'Throw away',
    onConfirm: async () => {
      await deleteBatch(item.batchId).catch(orSay("The files couldn't be thrown away. Try again in a minute."))
      onDiscarded()
    },
  }
}
