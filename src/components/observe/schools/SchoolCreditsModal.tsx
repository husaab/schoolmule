// src/components/observe/schools/SchoolCreditsModal.tsx
// Observe → Schools → High school: the Ministry number a school gave, and the
// periods in which it could grant Ontario credits. A period is never deleted:
// credits earned during it stay valid, so it is ended by giving its last day.
'use client'

import { useState } from 'react'
import { AcademicCapIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import { Button, Field, FieldRow, inputClass, ModalBody, ModalFooter, ModalHeader, RecordFacts } from '@/components/shared/modalKit'
import { addCreditPeriod, changeCreditPeriod } from '@/services/observeSchoolsService'
import type { ObserveHighSchool } from '@/services/types/highSchool'
import type { ObserveSchool } from '@/services/types/observeSchools'
import { useNotificationStore } from '@/store/useNotificationStore'

type Period = ObserveHighSchool['periods'][number]

function PeriodForm({ code, period, onSaved, onCancel }: { code: string; period: Period | null; onSaved: () => void; onCancel?: () => void }) {
  const [grantedOn, setGrantedOn] = useState(period?.grantedOn ?? '')
  const [endedOn, setEndedOn] = useState(period?.endedOn ?? '')
  const [note, setNote] = useState(period?.note ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const body = { grantedOn, endedOn: endedOn || null, note: note.trim() || null }
      await (period ? changeCreditPeriod(code, period.authorityId, body) : addCreditPeriod(code, body))
      onSaved()
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "It couldn't be saved.")
      setSaving(false)
    }
  }
  const key = period?.authorityId ?? 'new'
  return (
    <form className="space-y-4 rounded-xl border border-line p-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <FieldRow>
        <Field label="Can grant credits from" htmlFor={`from-${key}`} required>
          <input id={`from-${key}`} type="date" required value={grantedOn} onChange={(e) => setGrantedOn(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Last day" htmlFor={`to-${key}`} hint="Blank while it still can.">
          <input id={`to-${key}`} type="date" value={endedOn} onChange={(e) => setEndedOn(e.target.value)} className={inputClass} />
        </Field>
      </FieldRow>
      <Field label="Note" htmlFor={`note-${key}`} hint="Only you see this. For example, where you checked it.">
        <input id={`note-${key}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={inputClass} />
      </Field>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" loading={saving} disabled={!grantedOn}>{period ? 'Save' : 'Turn credits on'}</Button>
      </div>
    </form>
  )
}

function Body({ school, high, onClose, onChanged }: { school: ObserveSchool; high: ObserveHighSchool; onClose: () => void; onChanged: () => void }) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [editing, setEditing] = useState<string | null>(high.periods.some((p) => !p.endedOn) ? null : 'new')
  const saved = () => {
    notify(`Saved for ${school.name}`, 'success')
    onChanged()
    onClose()
  }
  return (
    <>
      <ModalHeader title="High school" subtitle={school.name} icon={AcademicCapIcon} />
      <ModalBody>
        <RecordFacts facts={[
          { label: 'Grades', value: high.enabled ? `Up to Grade ${high.topGrade}` : 'Off (the school turns this on)' },
          { label: 'Ministry number', value: high.ministrySchoolNumber ?? 'Not given' },
          { label: 'School board', value: high.boardName ?? 'None' },
        ]} />
        {high.creditRequestedAt && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">This school asked you to confirm that it can grant credits. Check its number on the Ministry&apos;s list first.</p>}
        {high.periods.map((p) => (editing === p.authorityId
          ? <PeriodForm key={p.authorityId} code={school.code} period={p} onSaved={saved} onCancel={() => setEditing(null)} />
          : (
            <div key={p.authorityId} className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3">
              <div className="min-w-0 text-sm">
                <p className="font-medium text-slate-900">{p.grantedOn} to {p.endedOn ?? 'now'}</p>
                {p.note && <p className="text-slate-500">{p.note}</p>}
              </div>
              <Button type="button" variant="secondary" onClick={() => setEditing(p.authorityId)}>{p.endedOn ? 'Edit' : 'Edit or end'}</Button>
            </div>
          )))}
        {high.enabled && editing === 'new' && <PeriodForm code={school.code} period={null} onSaved={saved} onCancel={high.periods.length ? () => setEditing(null) : undefined} />}
        {high.enabled && editing !== 'new' && !high.periods.some((p) => !p.endedOn) && <Button type="button" variant="secondary" onClick={() => setEditing('new')}>Add a period</Button>}
      </ModalBody>
      <ModalFooter><Button type="button" variant="secondary" onClick={onClose}>Close</Button></ModalFooter>
    </>
  )
}

export default function SchoolCreditsModal({ school, onClose, onChanged }: { school: ObserveSchool | null; onClose: () => void; onChanged: () => void }) {
  return (
    <Modal isOpen={school !== null} onClose={onClose} closeOnEscape ariaLabel="High school" style="w-full max-w-lg">
      {school?.highSchool && <Body key={school.code} school={school} high={school.highSchool} onClose={onClose} onChanged={onChanged} />}
    </Modal>
  )
}
