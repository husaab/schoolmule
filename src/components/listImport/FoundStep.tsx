'use client'

// Step 1, What we found: a card for each sheet, corrected in place.

import SaveStatusPill from '@/components/classroom/SaveStatusPill'
import { headerPrimary, PAGE_LEAD } from '@/components/shell/PageHeader'
import { checkBlocker, sheetTitle } from '@/lib/listImport'
import type { ImportSheet } from '@/services/types/listImport'
import SheetCard from './SheetCard'
import StepTitle from './StepTitle'
import type { SheetEdits } from './useSheetEdits'

interface Props {
  sheets: ImportSheet[]
  edits: SheetEdits
  /** Something was changed on this visit, so say whether it is saved. */
  touched: boolean
  movedHere: boolean
  checking: boolean
  error: string | null
  onCheck: () => void
}

export default function FoundStep({ sheets, edits, touched, movedHere, checking, error, onCheck }: Props) {
  const nothing = sheets.length > 0 && sheets.every((s) => s.kind === 'unknown')
  const settling = sheets.some((s) => edits.startingOver(s.sheetId))
  const blocker = settling ? 'One moment.' : checkBlocker(sheets)

  return (
    <>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4">
        <StepTitle take={movedHere}>What we found</StepTitle>
        {touched && <SaveStatusPill status={edits.status} onRetry={() => void edits.retry()} />}
      </div>
      <p className={`${PAGE_LEAD} mt-1`}>
        {nothing
          ? 'We couldn’t tell what is in these files. Choose what each sheet holds and where its columns go. Lists with headings like Name, Grade and Email are the easiest for us to read.'
          : 'Change anything that isn’t right. Nothing is saved to your school until you say so.'}
      </p>

      {sheets.length === 0 && <p className="border-t border-line py-6 text-sm text-slate-600">There was nothing to read in these files. Check that they have rows in them, then drop them in again.</p>}
      <div className="space-y-6">
        {sheets.map((sheet) => (
          <SheetCard
            key={sheet.sheetId}
            sheet={sheet}
            title={sheetTitle(sheet, sheets)}
            startingOver={edits.startingOver(sheet.sheetId)}
            failed={edits.status === 'error'}
            onChange={(patch) => edits.change(sheet.sheetId, patch)}
          />
        ))}
      </div>

      {sheets.length > 0 && (
        <>
          {error && <p role="alert" className="mt-6 rounded-lg bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" disabled={checking || blocker !== null} onClick={onCheck} aria-describedby={blocker ? 'check-blocker' : undefined} className={headerPrimary}>
              {checking ? 'Checking…' : 'Check these lists'}
            </button>
            {blocker && <p id="check-blocker" className="min-w-0 text-sm text-slate-600">{blocker}</p>}
          </div>
          <p className="mt-8 text-sm text-slate-500">We read your column headings to work this out. Your students’ details stay in SchoolMule.</p>
        </>
      )}
    </>
  )
}
