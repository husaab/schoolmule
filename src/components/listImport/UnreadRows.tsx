// Sheets with rows that had nothing in a column that is brought in. A note: it
// holds nothing up, and those rows are in no count.

import { problemText, sheetTitle } from '@/lib/listImport'
import type { ImportProblem, ImportSheet } from '@/services/types/listImport'

export default function UnreadRows({ notes, sheets }: { notes: ImportProblem[]; sheets: ImportSheet[] }) {
  return notes.map((note) => {
    const sheet = sheets.find((s) => s.sheetId === note.sheetId)
    return <p key={note.sheetId} className="break-words">{sheet && sheets.length > 1 && <><bdi>{sheetTitle(sheet, sheets)}</bdi>: </>}{problemText(note, 'unknown')}</p>
  })
}
