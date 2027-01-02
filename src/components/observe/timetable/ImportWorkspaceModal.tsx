// src/components/observe/timetable/ImportWorkspaceModal.tsx
'use client'
// Bring a free timetable generator workspace into a school's Schedule Planner: pick the school and
// its year, confirm, then say what was made ("Imported 3 timetables as drafts") with a link.
// It never shows what is in the workspace's setup.

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Modal from '@/components/shared/modal'
import { Button, ConfirmBody, Field, ModalBody, ModalFooter, ModalHeader, RecordFacts, selectClass } from '@/components/shared/modalKit'
import { errorMessage } from '@/components/timetableGenerator/service'
import { importNotes } from '@/lib/timetable/applyNotes'
import { importedLine, templateLabel } from '@/lib/observeTimetableLeads'
import { listSchools } from '@/services/observeSchoolsService'
import { importTimetableWorkspace, listSchoolYearsFor } from '@/services/observeTimetableService'
import type { ObserveSchool } from '@/services/types/observeSchools'
import type { ObserveSchoolYear, TimetableLead } from '@/services/types/observeTimetable'
import { useUserStore } from '@/store/useUserStore'

interface Props {
  lead: TimetableLead | null
  onClose: () => void
  onImported: () => void
}

type Step = 'pick' | 'confirm' | 'done'

export default function ImportWorkspaceModal({ lead, onClose, onImported }: Props) {
  const ownSchool = useUserStore((s) => s.user?.school ?? null)
  const [schools, setSchools] = useState<ObserveSchool[] | null>(null)
  const [school, setSchool] = useState('')
  const [years, setYears] = useState<ObserveSchoolYear[] | null>(null)
  const [yearId, setYearId] = useState('')
  const [step, setStep] = useState<Step>('pick')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [made, setMade] = useState<number | null>(null)
  const [notes, setNotes] = useState<string[]>([])

  useEffect(() => {
    if (!lead) return
    setStep('pick')
    setSchool('')
    setYears(null)
    setYearId('')
    setError(null)
    setMade(null)
    setNotes([])
    let live = true
    listSchools().then(
      (list) => live && setSchools([...list].sort((a, b) => a.name.localeCompare(b.name))),
      (err) => live && setError(errorMessage(err)),
    )
    return () => {
      live = false
    }
  }, [lead])

  useEffect(() => {
    setYears(null)
    setYearId('')
    if (!school) return
    let live = true
    listSchoolYearsFor(school).then(
      (list) => {
        if (!live) return
        setYears(list)
        setYearId((list.find((y) => y.isActive) ?? list[0])?.schoolYearId ?? '')
      },
      (err) => live && setError(errorMessage(err)),
    )
    return () => {
      live = false
    }
  }, [school])

  const schoolName = schools?.find((s) => s.code === school)?.name ?? school
  const yearLabel = years?.find((y) => y.schoolYearId === yearId)?.label ?? ''

  const run = async () => {
    if (!lead || working) return
    setWorking(true)
    setError(null)
    try {
      const out = await importTimetableWorkspace(lead.id, { school, schoolYearId: yearId })
      if (!out.ok) {
        // Nothing was imported: say why and stay on the confirm step.
        setError(out.message || "The import didn't go through. Try again.")
        return
      }
      setMade(out.scheduleIds.length)
      setNotes(importNotes(out))
      setStep('done')
      onImported()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setWorking(false)
    }
  }

  // The planner opens in the signed-in person's own school; for another school, its row in Schools.
  const link = school && school === ownSchool
    ? { href: '/admin-panel/schedule-planner', label: 'Open the Schedule Planner' }
    : { href: '/observe/schools', label: `Open ${schoolName} in Schools` }

  return (
    <Modal isOpen={lead !== null} onClose={onClose} closeOnEscape ariaLabel="Import timetables" style="w-full max-w-md">
      <ModalHeader title="Import into a school" subtitle={lead?.orgName || lead?.email || undefined} />
      <ModalBody>
        {step === 'pick' && (
          <>
            <Field label="School" htmlFor="tt-import-school">
              <select id="tt-import-school" value={school} onChange={(e) => setSchool(e.target.value)} className={selectClass} disabled={!schools}>
                <option value="">{schools ? 'Choose a school' : 'Loading schools…'}</option>
                {schools?.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="School year" htmlFor="tt-import-year" hint="The planner of this year gets the setup and the timetables as drafts.">
              <select id="tt-import-year" value={yearId} onChange={(e) => setYearId(e.target.value)} className={selectClass} disabled={!years || years.length === 0}>
                {!school && <option value="">Choose a school first</option>}
                {school && !years && <option value="">Loading years…</option>}
                {years?.length === 0 && <option value="">This school has no years yet</option>}
                {years?.map((y) => <option key={y.schoolYearId} value={y.schoolYearId}>{y.label}{y.isActive ? ' (current)' : ''}</option>)}
              </select>
            </Field>
          </>
        )}
        {step === 'confirm' && lead && (
          <>
            <ConfirmBody tone="warning">
              This replaces the Schedule Planner setup of {schoolName} for {yearLabel} with this workspace&apos;s, and adds its timetables as drafts. Published timetables aren&apos;t changed.
            </ConfirmBody>
            <RecordFacts
              facts={[
                { label: 'Workspace', value: lead.orgName || '-' },
                { label: 'Kind', value: templateLabel(lead.template) || '-' },
                { label: 'Timetables', value: String(lead.scheduleCount) },
                { label: 'Into', value: `${schoolName}, ${yearLabel}` },
              ]}
            />
          </>
        )}
        {step === 'done' && made !== null && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-900">{importedLine(made)}</p>
            {notes.map((n) => <p key={n} className="text-sm text-slate-700">{n}</p>)}
            <Link href={link.href} className="text-sm font-medium text-accent underline underline-offset-4">{link.label}</Link>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      </ModalBody>
      <ModalFooter>
        {step === 'pick' && (
          <>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button onClick={() => setStep('confirm')} disabled={!school || !yearId}>Next</Button>
          </>
        )}
        {step === 'confirm' && (
          <>
            <Button variant="secondary" onClick={() => setStep('pick')} disabled={working}>Back</Button>
            <Button onClick={() => void run()} loading={working}>Import</Button>
          </>
        )}
        {step === 'done' && <Button onClick={onClose}>Done</Button>}
      </ModalFooter>
    </Modal>
  )
}
