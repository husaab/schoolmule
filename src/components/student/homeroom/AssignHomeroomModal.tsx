'use client'
// Students → Assign homeroom → Choose teacher: one homeroom teacher for the
// ticked students, showing whose teacher is replaced before anything is saved.

import { useEffect, useMemo, useState } from 'react'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { setHomeroom } from '@/services/studentService'
import { getTeachersBySchool } from '@/services/teacherService'
import type { StudentPayload } from '@/services/types/student'
import type { TeacherPayload } from '@/services/types/teacher'
import { NO_HOMEROOM, homeroomAction, homeroomPlan, homeroomSaved, replacedHeading, studentCount } from '@/lib/homeroom'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'

interface Props {
  students: StudentPayload[]
  onClose: () => void
  onSaved: () => void
}

export default function AssignHomeroomModal({ students, onClose, onSaved }: Props) {
  const school = useUserStore((s) => s.user.school)
  const notify = useNotificationStore((s) => s.showNotification)
  const [teachers, setTeachers] = useState<TeacherPayload[] | null>(null)
  const [to, setTo] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!school) return
    let live = true
    getTeachersBySchool(school)
      .then((res) => {
        if (live) setTeachers(res.data ?? [])
      })
      .catch(() => {
        if (live) notify("The teachers couldn't be loaded. Close this and try again.", 'error')
      })
    return () => {
      live = false
    }
  }, [school, notify])

  const options = useMemo(
    () => [...(teachers ?? []).map((t) => ({ value: t.userId, label: t.fullName })), { value: NO_HOMEROOM, label: 'No homeroom (remove it)' }],
    [teachers],
  )
  const plan = homeroomPlan(students, to)
  const teacher = teachers?.find((t) => t.userId === to)?.fullName ?? ''
  const after = to === NO_HOMEROOM ? 'No homeroom' : teacher

  const save = async () => {
    setSaving(true)
    try {
      await setHomeroom(students.map((s) => s.studentId), to === NO_HOMEROOM ? null : to)
      notify(homeroomSaved(plan.count, to, teacher), 'success')
      onSaved()
    } catch (err) {
      notify(err instanceof Error && err.message ? err.message : "The homeroom couldn't be assigned", 'error')
      setSaving(false)
    }
  }

  return (
    <Modal isOpen onClose={onClose} style="w-full max-w-lg">
      <ModalHeader title="Assign homeroom" subtitle={`${studentCount(students.length)} selected`} />
      <ModalBody>
        <Field label="New homeroom teacher">
          <SearchableSelect
            ariaLabel="New homeroom teacher"
            options={options}
            value={to}
            onChange={setTo}
            placeholder={teachers ? 'Choose a teacher' : 'Loading teachers…'}
            searchPlaceholder="Find a teacher"
            disabled={!teachers || saving}
          />
        </Field>
        {plan.replaced.length > 0 && (
          <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm">
            <p className="font-semibold text-amber-900">{replacedHeading(plan.replaced.length, to)}</p>
            <ul className="mt-2 max-h-52 divide-y divide-amber-200/70 overflow-y-auto border-t border-amber-200/70">
              {plan.replaced.map((s) => (
                <li key={s.studentId} className="flex flex-wrap justify-between gap-x-3 py-2">
                  <span className="font-medium text-slate-900">{s.name}</span>
                  <span className="text-slate-700">
                    <span className="sr-only">from </span>
                    <s className="text-slate-500">{s.homeroomTeacherName ?? 'Another teacher'}</s>
                    <span aria-hidden="true"> → </span>
                    <span className="sr-only"> to </span>
                    {after}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {(plan.added.length > 0 || plan.same.length > 0) && (
          <div className="space-y-1 text-sm text-slate-600">
            {plan.added.length > 0 && <p>{studentCount(plan.added.length)} with no homeroom will get {teacher}.</p>}
            {plan.same.length > 0 && <p>{studentCount(plan.same.length)} {plan.same.length === 1 ? 'needs' : 'need'} no change.</p>}
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button onClick={save} loading={saving} disabled={plan.count === 0}>
          {homeroomAction(plan, to)}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
