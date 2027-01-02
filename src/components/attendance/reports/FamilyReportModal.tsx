'use client'

// A parent tells the school: one child or several are away, late or leaving
// early. Also changes a report they wrote. The school decides what it marks.

import { useState } from 'react'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import { draftOf, draftProblem, emptyReport, readyReport } from '@/lib/absenceReports'
import { changeMyAbsenceReport, reportAbsence } from '@/services/parentPortalService'
import type { FamilyReport, FamilyReports } from '@/services/types/attendance'
import { useNotificationStore } from '@/store/useNotificationStore'
import type { ChildLite } from '@/store/useSelectedChildStore'
import ReportFields from './ReportFields'

/** What the dialog starts from: a report to change, or a child and a day. */
export interface ReportStart {
  report?: FamilyReport
  studentId?: string
  day?: string
}

interface FamilyReportModalProps {
  start: ReportStart | null
  info: FamilyReports
  family: readonly ChildLite[]
  onClose: () => void
  onDone: () => void
}

function Form({ start, info, family, onClose, onDone }: FamilyReportModalProps & { start: ReportStart }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const { report } = start
  const [draft, setDraft] = useState(() => (report ? draftOf(report) : emptyReport(start.day ?? info.today)))
  const [picked, setPicked] = useState<string[]>(() => (start.studentId ? [start.studentId] : family.length === 1 ? [family[0].studentId] : []))
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // A reason the school retired since stays on the report it was picked for.
  const reasons = report?.reasonId && !info.reasons.some((r) => r.reasonId === report.reasonId)
    ? [...info.reasons, { reasonId: report.reasonId, label: report.reason ?? 'Reason' }]
    : info.reasons
  const needsReason = reasons.length > 0

  const send = async () => {
    const missing = (!report && picked.length === 0 && 'Pick your child.') || draftProblem(draft, { needsReason })
    if (missing) return setProblem(missing)
    setSaving(true)
    setProblem(null)
    try {
      if (report) await changeMyAbsenceReport(report.reportId, readyReport(draft))
      else await reportAbsence(picked, readyReport(draft))
      notify(report ? 'Your change was sent to the school.' : 'Thank you. The school can see it now.', 'success')
      onDone()
      onClose()
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'That didn’t work. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void send()
      }}
    >
      <ModalHeader title={report ? `Change ${report.studentName.split(' ')[0]}’s report` : 'Report an absence'} />
      <ModalBody>
        {!report && family.length > 1 && (
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-slate-700">Who?</legend>
            <div className="flex flex-wrap gap-2">
              {family.map((c) => {
                const on = picked.includes(c.studentId)
                return (
                  <label
                    key={c.studentId}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-sm transition-colors focus-within:ring-2 focus-within:ring-amber-600 ${on ? 'bg-amber-100 font-medium text-amber-950' : 'bg-fill text-slate-700 hover:bg-slate-200'}`}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => setPicked((ids) => (on ? ids.filter((id) => id !== c.studentId) : [...ids, c.studentId]))}
                      className="h-4 w-4 accent-amber-700"
                    />
                    {c.name.split(' ')[0]}
                  </label>
                )
              })}
            </div>
          </fieldset>
        )}
        <ReportFields
          parent
          draft={draft}
          onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
          reasons={reasons}
          needsReason={needsReason}
          noteHint="The office and your child’s teachers can read this."
        />
        {problem && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{problem}</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="warning" loading={saving}>{report ? 'Save changes' : 'Tell the school'}</Button>
      </ModalFooter>
    </form>
  )
}

export default function FamilyReportModal(props: FamilyReportModalProps) {
  return (
    <Modal isOpen={props.start !== null} onClose={props.onClose} size="lg" ariaLabel="Report an absence">
      {props.start && <Form {...props} start={props.start} />}
    </Modal>
  )
}
