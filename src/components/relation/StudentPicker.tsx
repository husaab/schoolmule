'use client'

// Choosing one or more students of this school year, by name, with a grade
// filter for a name that several have. Adding a relation and adding a parent
// (Users → Add people) ask it the same way.

import { useEffect, useMemo, useState } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { getGradeDisplayName, getGradeNumericValue, type GradeValue } from '@/lib/schoolUtils'
import { getAllStudents } from '@/services/studentService'
import type { StudentPayload } from '@/services/types/student'
import { useNotificationStore } from '@/store/useNotificationStore'
import { useUserStore } from '@/store/useUserStore'
import PersonCombobox from './PersonCombobox'

export interface PresetStudent {
  studentId: string
  name: string
  grade: GradeValue | null
}

interface Props {
  label: string
  selected: PresetStudent[]
  onChange: (next: PresetStudent[]) => void
}

export default function StudentPicker({ label, selected, onChange }: Props) {
  const school = useUserStore((s) => s.user.school)
  const notify = useNotificationStore((s) => s.showNotification)
  const [students, setStudents] = useState<StudentPayload[] | null>(null)
  const [grade, setGrade] = useState('')

  useEffect(() => {
    if (!school) return
    let here = true
    getAllStudents(school)
      .then((res) => { if (here) setStudents(res.data ?? []) })
      .catch(() => {
        if (!here) return
        setStudents([])
        notify('Your students couldn’t be loaded. Close this and try again.', 'error')
      })
    return () => { here = false }
  }, [school, notify])

  const all = useMemo(() => students ?? [], [students])
  const grades = useMemo(
    () => [...new Set(all.filter((s) => s.grade != null).map((s) => String(s.grade)))].sort((a, b) => getGradeNumericValue(a) - getGradeNumericValue(b)),
    [all],
  )
  const picked = useMemo(() => new Set(selected.map((s) => s.studentId)), [selected])
  const remove = (studentId: string) => onChange(selected.filter((s) => s.studentId !== studentId))
  const toggle = (studentId: string) => {
    if (picked.has(studentId)) return remove(studentId)
    const student = all.find((s) => s.studentId === studentId)
    if (student) onChange([...selected, { studentId, name: student.name, grade: student.grade }])
  }

  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-sm font-medium text-slate-700">{label}</p>
      {selected.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2">
          {selected.map((student) => (
            <li key={student.studentId} className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-cyan-200 bg-cyan-50 py-1 pl-3 pr-1">
              <span className="truncate text-sm font-medium text-slate-900">{student.name}</span>
              <span className="shrink-0 text-xs text-slate-500">{getGradeDisplayName(student.grade)}</span>
              <button
                type="button"
                onClick={() => remove(student.studentId)}
                aria-label={`Remove ${student.name}`}
                className="shrink-0 cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-cyan-100 hover:text-slate-600"
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="min-w-0 flex-1">
          <PersonCombobox
            options={all.filter((s) => !grade || String(s.grade) === grade).map((s) => ({ id: s.studentId, primary: s.name, secondary: getGradeDisplayName(s.grade) }))}
            selected={null}
            pickedIds={picked}
            onSelect={(opt) => toggle(opt.id)}
            placeholder={selected.length ? 'Add another student…' : 'Search students…'}
            loading={students === null}
          />
        </div>
        <SearchableSelect
          options={grades.map((g) => ({ value: g, label: getGradeDisplayName(g) }))}
          value={grade}
          onChange={setGrade}
          allLabel="All grades"
          ariaLabel="Filter by grade"
          searchPlaceholder="Find a grade"
          className="w-full shrink-0 sm:w-40"
        />
      </div>
    </div>
  )
}
