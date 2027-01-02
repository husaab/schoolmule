'use client'

// The office writes down what a family told it on the phone or at the door, or
// changes a report a parent sent.

import { useEffect, useMemo, useState } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { draftOf, draftProblem, emptyReport, readyReport } from '@/lib/absenceReports'
import { NOTE_HINT, excusedLabel, offeredReasons } from '@/lib/attendanceReasons'
import { getGradeLabel, type GradeValue } from '@/lib/schoolUtils'
import { createAbsenceReport, updateAbsenceReport } from '@/services/attendanceService'
import { getAllStudents } from '@/services/studentService'
import type { AbsenceReport, AttendanceReason } from '@/services/types/attendance'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import ReportFields from './ReportFields'

interface StaffReportModalProps {
  /** 'new', a report to change, or null when closed. */
  open: 'new' | AbsenceReport | null
  today: string
  reasons: readonly AttendanceReason[]
  onClose: () => void
  onDone: () => void
}

function Form({ open, today, reasons, onClose, onDone }: StaffReportModalProps & { open: 'new' | AbsenceReport }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const school = useUserStore((s) => s.user.school)
  const report = open === 'new' ? null : open
  const [draft, setDraft] = useState(() => (report ? draftOf(report) : emptyReport(today)))
  const [picked, setPicked] = useState<string[]>([])
  const [students, setStudents] = useState<{ studentId: string; name: string; grade: GradeValue | null }[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (report || !school) return
    getAllStudents(school).then((res) => setStudents(res.data ?? []), () => setProblem('The students couldn’t be loaded. Close this and try again.'))
  }, [report, school])

  const nameOf = useMemo(() => new Map((students ?? []).map((s) => [s.studentId, s.name])), [students])
  const options = useMemo(
    () =>
      (students ?? [])
        .filter((s) => !picked.includes(s.studentId))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => ({ value: s.studentId, label: s.grade === null ? s.name : `${s.name} · Grade ${getGradeLabel(s.grade)}` })),
    [students, picked],
  )

  const save = async () => {
    const missing = (!report && picked.length === 0 && 'Pick a student.') || draftProblem(draft)
    if (missing) return setProblem(missing)
    setSaving(true)
    setProblem(null)
    try {
      if (report) await updateAbsenceReport(report.reportId, readyReport(draft))
      else await createAbsenceReport(picked, readyReport(draft))
      notify(report ? 'The report was changed.' : 'The report was added.', 'success')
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
        void save()
      }}
    >
      <ModalHeader title={report ? 'Change report' : 'Add a report'} subtitle={report ? report.studentName : 'For a family that called or wrote to the office.'} />
      <ModalBody>
        {!report && (
          <Field label={picked.length ? 'Students' : 'Student'}>
            {picked.length > 0 && (
              <ul className="mb-2 flex flex-wrap gap-1.5">
                {picked.map((id) => (
                  <li key={id} className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pl-3 pr-1 text-sm text-accent-strong">
                    {nameOf.get(id)}
                    <button
                      type="button"
                      aria-label={`Leave out ${nameOf.get(id)}`}
                      onClick={() => setPicked((ids) => ids.filter((x) => x !== id))}
                      className="cursor-pointer rounded-full p-1 hover:bg-white/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <XMarkIcon className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <SearchableSelect
              value=""
              options={options}
              onChange={(id) => id && setPicked((ids) => [...ids, id])}
              disabled={!students}
              placeholder={!students ? 'Loading students…' : picked.length ? 'Add a brother or sister…' : 'Pick a student…'}
              searchPlaceholder="Search by name…"
              ariaLabel="Student"
            />
          </Field>
        )}
        <ReportFields
          draft={draft}
          onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
          reasons={offeredReasons(reasons, report?.reasonId ?? null).map((r) => ({ reasonId: r.reasonId, label: `${r.label} (${excusedLabel(r.excused).toLowerCase()})` }))}
          noteHint={report && !report.byStaff ? 'Written by the family. Staff can read it, and so can whoever wrote it.' : NOTE_HINT}
        />
        {problem && <p role="alert" className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{problem}</p>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={saving}>{report ? 'Save' : 'Add report'}</Button>
      </ModalFooter>
    </form>
  )
}

export default function StaffReportModal(props: StaffReportModalProps) {
  return (
    <Modal isOpen={props.open !== null} onClose={props.onClose} size="lg" ariaLabel={props.open === 'new' ? 'Add a report' : 'Change report'}>
      {props.open !== null && <Form {...props} open={props.open} />}
    </Modal>
  )
}
