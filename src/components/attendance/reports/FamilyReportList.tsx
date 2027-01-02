'use client'

// What was reported about a parent's children: theirs to change or take back,
// another guardian's or the office's only to see.

import { useState } from 'react'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import PageSection from '@/components/shell/PageSection'
import { daysWords, kindWords } from '@/lib/absenceReports'
import { cancelMyAbsenceReport } from '@/services/parentPortalService'
import type { FamilyReport } from '@/services/types/attendance'
import { useNotificationStore } from '@/store/useNotificationStore'

const action = 'min-h-9 cursor-pointer rounded-lg px-2.5 text-sm font-medium text-amber-800 hover:bg-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600'

interface FamilyReportListProps {
  reports: readonly FamilyReport[]
  /** Name the child on each row (several children on the page). */
  named: boolean
  today: string
  onEdit: (report: FamilyReport) => void
  onChanged: () => void
}

export default function FamilyReportList({ reports, named, today, onEdit, onChanged }: FamilyReportListProps) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)
  if (reports.length === 0) return null
  // What is still to come first, then the last days.
  const rows = [...reports.filter((r) => r.to >= today), ...reports.filter((r) => r.to < today).reverse()]

  const takeBack = (r: FamilyReport) =>
    setConfirm({
      title: 'Take this report back?',
      message: <>The school will no longer see that {r.studentName.split(' ')[0]} is {r.kind === 'absent' ? 'away' : r.kind === 'late' ? 'coming late' : 'leaving early'} ({daysWords(r.from, r.to)}).</>,
      confirmLabel: 'Take it back',
      onConfirm: async () => {
        try {
          await cancelMyAbsenceReport(r.reportId)
          notify('Your report was taken back.', 'success')
        } catch (e) {
          notify(e instanceof Error ? e.message : 'That didn’t work. Please try again.', 'error')
        }
        onChanged()
      },
    })

  return (
    <PageSection title="Told to the school" className="mb-8">
      <ul className="border-t border-line">
        {rows.map((r) => (
          <li key={r.reportId} className="flex flex-wrap items-start gap-x-4 gap-y-1 border-b border-line py-2.5 text-sm">
            <span className="min-w-0 flex-1 basis-56">
              <span className="block font-medium text-slate-900">
                {named && `${r.studentName.split(' ')[0]} · `}{daysWords(r.from, r.to)}
              </span>
              <span className="block break-words text-slate-600">
                {kindWords(r)}{r.reason && `, ${r.reason}`}{r.note && `. “${r.note}”`}
              </span>
              {!r.mine && <span className="block text-slate-500">{r.byStaff ? 'Written down by the office' : 'From another guardian'}</span>}
            </span>
            {r.mine && (
              <span className="-mx-2.5 flex shrink-0">
                <button type="button" onClick={() => onEdit(r)} aria-label={`Change ${r.studentName}’s report for ${daysWords(r.from, r.to)}`} className={action}>Change</button>
                <button type="button" onClick={() => takeBack(r)} aria-label={`Take back ${r.studentName}’s report for ${daysWords(r.from, r.to)}`} className={action}>Take back</button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </PageSection>
  )
}
