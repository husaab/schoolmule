'use client'
// Adds or edits a course: one from the Ministry's list, found by its code or
// name, or one of the school's own.

import { useState } from 'react'
import { BookOpenIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import Segmented from '@/components/shared/Segmented'
import { Button, Field, FieldRow, ModalBody, ModalFooter, ModalHeader, inputClass, selectClass } from '@/components/shared/modalKit'
import { useSchoolGrades } from '@/hooks/useSchoolGrades'
import { courseInput, courseProblem, creditWords, draftOf, fromMinistry, ownCourse, typedRecipe, type CourseDraft } from '@/lib/courses'
import { isSecondaryGrade } from '@/lib/grades'
import { createCourse, updateCourse } from '@/services/highSchoolService'
import type { Course, CourseList, SecondaryGrade } from '@/services/types/highSchool'
import { isApiError } from '@/services/apiClient'
import { wordsOf } from '../words'
import MinistryCourseSearch from './MinistryCourseSearch'
import RecipeFields from './RecipeFields'

interface CourseModalProps {
  /** The course to edit, or null to add one. */
  course: Course | null
  list: CourseList
  onClose: () => void
  onSaved: (course: Course, done: string) => void
}

function CourseForm({ course, list, onClose, onSaved }: CourseModalProps) {
  const { credits, codes } = useSchoolGrades()
  const [draft, setDraft] = useState<CourseDraft | null>(() => (course ? draftOf(course) : credits ? null : ownCourse()))
  const [recipeTouched, setRecipeTouched] = useState(Boolean(course))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The server's words about marks that would change. */
  const [asking, setAsking] = useState<string | null>(null)
  const set = (change: Partial<CourseDraft>) => { setError(null); setDraft((d) => (d ? { ...d, ...change } : d)) }
  const problem = draft && courseProblem(draft)
  const fixed = Boolean(course?.taken)

  const save = async (confirmed = false) => {
    if (!draft || problem) return
    setBusy(true)
    setError(null)
    try {
      const input = courseInput(draft)
      if (course) {
        const saved = await updateCourse(course.courseId, { ...input, ...(confirmed && { confirmed }) })
        onSaved(saved, saved.classesChanged ? `${saved.code} saved, and ${saved.classesChanged === 1 ? 'its class was' : `its ${saved.classesChanged} classes were`} updated.` : `${saved.code} saved.`)
      } else {
        const made = await createCourse(input)
        onSaved(made, `${made.code} was added.`)
      }
    } catch (err) {
      if (isApiError(err) && err.code === 'CONFIRM_RECIPE') setAsking(err.message)
      else { setAsking(null); setError(wordsOf(err, "The course couldn't be saved. Try again.")) }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save() }}>
      <ModalHeader title={course ? `Edit ${course.code}` : 'Add a course'} subtitle={course?.title} icon={BookOpenIcon} />
      <ModalBody>
        {!course && credits && (
          <Segmented
            label="Kind of course"
            value={draft && !draft.isMinistry ? 'own' : 'ministry'}
            onChange={(kind) => { setError(null); setRecipeTouched(false); setDraft(kind === 'own' ? ownCourse() : null) }}
            options={[{ id: 'ministry', label: 'Ministry course' }, { id: 'own', label: 'Our own course' }]}
          />
        )}
        {!draft && <MinistryCourseSearch onPick={(c) => setDraft(fromMinistry(c))} />}

        {draft && (
          <>
            {draft.isMinistry && !course && (
              <p className="flex flex-wrap items-baseline justify-between gap-x-4 rounded-xl bg-side px-3.5 py-2.5 text-sm text-slate-700">
                <span><strong className="text-slate-900">{draft.code}</strong> · {[draft.grade && `Grade ${draft.grade}`, creditWords(draft.creditValue)].filter(Boolean).join(' · ')}</span>
                <button type="button" onClick={() => setDraft(null)} className="cursor-pointer font-medium text-accent hover:text-accent-strong">Choose another</button>
              </p>
            )}
            {!draft.isMinistry && (
              <p className="text-sm text-slate-500">
                A course of your own has marks and prints on your report cards. It doesn’t earn an Ontario credit.
              </p>
            )}
            {fixed && <p className="text-sm text-slate-500">Classes have used {course?.code}, so its code and grade stay as they are.</p>}

            {(!draft.isMinistry || course) && (
              <FieldRow>
                <Field label="Code" htmlFor="course-code" required hint={draft.isMinistry ? undefined : 'Your own, such as ISL9.'}>
                  <input id="course-code" value={draft.code} maxLength={12} disabled={fixed || draft.isMinistry} onChange={(e) => set({ code: e.target.value.toUpperCase() })} className={inputClass} />
                </Field>
                <Field label="Grade" htmlFor="course-grade" required>
                  <select
                    id="course-grade"
                    value={draft.grade}
                    disabled={fixed || draft.isMinistry}
                    onChange={(e) => {
                      const grade = e.target.value as SecondaryGrade
                      // The usual split for the grade, until somebody types their own.
                      set({ grade, ...(!recipeTouched && { recipe: typedRecipe(list.recipes[grade]) }) })
                    }}
                    className={selectClass}
                  >
                    <option value="" disabled>Select grade</option>
                    {codes.filter(isSecondaryGrade).map((g) => <option key={g} value={g}>Grade {g}</option>)}
                  </select>
                </Field>
              </FieldRow>
            )}
            <Field label="Name" htmlFor="course-title" required>
              <input id="course-title" value={draft.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} className={inputClass} placeholder="e.g. Islamic Studies" />
            </Field>
            <FieldRow>
              <Field label="Subject" htmlFor="course-subject">
                <select id="course-subject" value={draft.subjectArea} onChange={(e) => set({ subjectArea: e.target.value })} disabled={draft.isMinistry} className={selectClass}>
                  {list.subjects.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </Field>
              <Field label="Hours" htmlFor="course-hours" hint={draft.isMinistry ? 'A full credit is scheduled for 110 hours.' : 'Leave blank if you don’t track them.'}>
                <input id="course-hours" inputMode="numeric" value={draft.hours} onChange={(e) => set({ hours: e.target.value })} className={inputClass} />
              </Field>
            </FieldRow>
            {draft.isMinistry && (
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" checked={draft.online} onChange={(e) => set({ online: e.target.checked })} className="mt-0.5 h-4 w-4 cursor-pointer accent-cyan-600" />
                <span>
                  <span className="block font-medium text-slate-800">Taught online</span>
                  <span className="block text-slate-500">Counts toward the two online credits a diploma asks for.</span>
                </span>
              </label>
            )}
            <RecipeFields
              value={draft.recipe}
              onChange={(recipe) => { setRecipeTouched(true); set({ recipe }) }}
              note={draft.isMinistry ? 'Filled in from Ontario’s rules for this course. Change it only if the Ministry or your board tells you to.' : 'Every class of this course uses it.'}
            />
          </>
        )}
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{error}</p>}
        {asking && (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
            <p>{asking}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button type="button" variant="warning" loading={busy} onClick={() => void save(true)}>Change the marks</Button>
              <Button type="button" variant="secondary" disabled={busy} onClick={() => setAsking(null)}>Go back</Button>
            </div>
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={busy && !asking} disabled={!draft || Boolean(problem) || Boolean(asking)} title={problem ?? undefined}>{course ? 'Save' : 'Add course'}</Button>
      </ModalFooter>
    </form>
  )
}

export default function CourseModal({ isOpen, ...rest }: CourseModalProps & { isOpen: boolean }) {
  return (
    <Modal isOpen={isOpen} onClose={rest.onClose} size="lg">
      {isOpen && <CourseForm {...rest} />}
    </Modal>
  )
}
