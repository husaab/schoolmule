'use client'

// Step 1, What we found: a card for each sheet, corrected in place.

import Link from 'next/link'
import { headerPrimary, PAGE_LEAD } from '@/components/shell/PageHeader'
import { AI_PRIVACY_PATH, checkBlocker, sheetTitle } from '@/lib/listImport'
import type { ImportSheet } from '@/services/types/listImport'
import SheetCard from './SheetCard'
import StepTitle from './StepTitle'
import type { SheetEdits } from './useSheetEdits'

interface Props {
  sheets: ImportSheet[]
  edits: SheetEdits
  movedHere: boolean
  checking: boolean
  error: string | null
  onCheck: () => void
}

export default function FoundStep({ sheets, edits, movedHere, checking, error, onCheck }: Props) {
  const nothing = sheets.length > 0 && sheets.every((s) => s.kind === 'unknown')
  const settling = sheets.some((s) => edits.startingOver(s.sheetId))
  const blocker = !settling ? checkBlocker(sheets) : edits.status === 'error' ? 'Your last change didn’t save. Press Retry at the top.' : 'One moment.'

  return (
    <>
      <StepTitle take={movedHere}>What we found</StepTitle>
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
            locked={checking}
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
          {/* What it says is in the privacy policy too: change both together. */}
          <p className="mt-8 max-w-[68ch] text-sm text-slate-500">
            We use AI from OpenAI to read your lists and work out what each column is. The first rows of each list are sent to OpenAI for this.{' '}
            <Link href={AI_PRIVACY_PATH} target="_blank" rel="noopener" className="rounded underline underline-offset-2 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">How we use AI</Link>
          </p>
        </>
      )}
    </>
  )
}
