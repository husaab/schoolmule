// What there is to say about whole sheets, on Check and Done: rows with nothing
// in a column that is brought in, or names that may have been read wrongly.
// Notes: they hold nothing up, and are in no count.

import { noteText, sheetTitle } from '@/lib/listImport'
import type { ImportProblem, ImportSheet } from '@/services/types/listImport'

export default function SheetNotes({ notes, sheets, isIn = false }: { notes: ImportProblem[]; sheets: ImportSheet[]; /** The lists have come in. */ isIn?: boolean }) {
  return notes.map((note) => {
    const sheet = sheets.find((s) => s.sheetId === note.sheetId)
    return <p key={`${note.sheetId} ${note.code}`} className="break-words">{sheet && sheets.length > 1 && <><bdi>{sheetTitle(sheet, sheets)}</bdi>: </>}{noteText(note, isIn)}</p>
  })
}
