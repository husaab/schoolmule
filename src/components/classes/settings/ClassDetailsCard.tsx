// File: src/components/classes/settings/ClassDetailsCard.tsx
'use client'

import React, { useState } from 'react'
import { updateClass } from '@/services/classService'
import type { ClassPayload } from '@/services/types/class'
import type { TeacherPayload } from '@/services/types/teacher'
import type { TermPayload } from '@/services/types/term'
import { useUserStore } from '@/store/useUserStore'
import { useAccess } from '@/hooks/useAccess'
import { showDay } from '@/lib/calendarDay'
import { pickableTeachers } from '@/lib/classTeacherChoices'
import { useNotificationStore } from '@/store/useNotificationStore'
import { getGradeDisplayName, GradeValue } from '@/lib/schoolUtils'
import { useSchoolGrades } from '@/hooks/useSchoolGrades'
import { useCourses } from '@/hooks/useCourses'
import { classCourseLine } from '@/lib/courses'
import { isSecondaryGrade } from '@/lib/grades'
import { termsForGrade } from '@/lib/terms'
import ClassCourseField, { type ClassCourseChoice } from '@/components/highSchool/ClassCourseField'
import { wordsOf } from '@/components/highSchool/words'
import {
  AcademicCapIcon,
  CalendarDaysIcon,
  PencilSquareIcon,
} from '@heroicons/react/24/outline'

interface ClassDetailsCardProps {
  classData: ClassPayload
  teachers: TeacherPayload[]
  terms: TermPayload[]
  loadingTeachers: boolean
  loadingTerms: boolean
  currentTermData: TermPayload | null
  onSaved: (updated: ClassPayload) => void
  /** Hide Edit (a past school year, for teachers). */
  readOnly?: boolean
}

const ClassDetailsCard: React.FC<ClassDetailsCardProps> = ({
  classData,
  teachers,
  terms,
  loadingTeachers,
  loadingTerms,
  currentTermData,
  onSaved,
  readOnly = false,
}) => {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const selfId = useUserStore((s) => s.user.id)
  const gradeOptions = useSchoolGrades().options
  // Handing the class to another teacher is classes.manage (the API's rule);
  // otherwise an edit keeps the current lead.
  const { canAny } = useAccess()
  const leadChoices = pickableTeachers(teachers, {
    managesClasses: canAny('classes.manage', 'classes.all'),
    selfId,
    currentLeadId: classData.teacherId,
  })

  const [isEditing, setIsEditing] = useState(false)
  const [editSubject, setEditSubject] = useState('')
  const [editGrade, setEditGrade] = useState<GradeValue | ''>('')
  const [editTeacherId, setEditTeacherId] = useState<string>('')
  const [editTermId, setEditTermId] = useState<string>('')
  const [editCourse, setEditCourse] = useState<ClassCourseChoice>({ courseId: null, span: 'semester' })
  const highSchool = isSecondaryGrade(editGrade)
  const { courses, failed: coursesFailed } = useCourses(isEditing && highSchool)
  // The grade's own terms, and the one the class is in (it may not have been moved over).
  const own = termsForGrade(terms, editGrade)
  const termChoices = terms.filter((t) => own.includes(t) || t.termId === classData.termId)
  const chosenTermId = termChoices.some((t) => t.termId === editTermId) ? editTermId : ''
  const allYear = editCourse.courseId !== null && editCourse.span === 'full_year'

  const { subject, grade, teacherName, termName } = classData

  // The form starts from the class as saved each time Edit is pressed.
  const startEditing = () => {
    setEditSubject(classData.subject)
    setEditGrade(classData.grade)
    setEditTeacherId(classData.teacherId)
    setEditTermId(classData.termId || '')
    setEditCourse({ courseId: classData.course?.courseId ?? null, span: classData.course?.span ?? 'semester' })
    setIsEditing(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (
      editSubject.trim() === '' ||
      editGrade === '' ||
      editTeacherId.trim() === '' ||
      chosenTermId === ''
    ) {
      showNotification('All fields are required', 'error')
      return
    }

    const selectedTeacher = teachers.find((t) => t.userId === editTeacherId)
    if (!selectedTeacher) {
      showNotification('Selected teacher not found', 'error')
      return
    }

    const selectedTerm = terms.find((t) => t.termId === chosenTermId)
    if (!selectedTerm) {
      showNotification('Selected term not found', 'error')
      return
    }

    try {
      const payload = {
        grade:       editGrade as GradeValue,
        subject:     editSubject.trim(),
        teacherName: selectedTeacher.fullName,
        teacherId:   selectedTeacher.userId,
        termId:      selectedTerm.termId,
        termName:    selectedTerm.name,
        // Left out while the class has no course and isn't given one.
        ...((classData.course || editCourse.courseId) && { courseId: editCourse.courseId, ...(editCourse.courseId && { courseSpan: editCourse.span }) }),
      }
      const res = await updateClass(classData.classId, payload)
      if (res.status === 'success') {
        const updatedRaw = res.data
        onSaved({
          classId:        updatedRaw.classId,
          school:         updatedRaw.school,
          grade:          updatedRaw.grade,
          subject:        updatedRaw.subject,
          teacherName:    updatedRaw.teacherName,
          teacherId:      updatedRaw.teacherId,
          termId:         updatedRaw.termId,
          termName:       updatedRaw.termName,
          createdAt:      updatedRaw.createdAt,
          lastModifiedAt: updatedRaw.lastModifiedAt,
          additionalTeachers: updatedRaw.additionalTeachers ?? [],
          course:         updatedRaw.course ?? null,
        })
        showNotification('Class updated successfully', 'success')
        setIsEditing(false)
      } else {
        showNotification(res.message || 'Failed to update class', 'error')
      }
    } catch (err) {
      console.error('Error updating class:', err)
      showNotification(wordsOf(err, 'Error updating class'), 'error')
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      {/* Card Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center">
            <AcademicCapIcon className="w-5 h-5 text-white" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">Details</h2>
        </div>
        {readOnly ? null : !isEditing ? (
          <button
            onClick={startEditing}
            className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-white rounded-xl hover:bg-accent-strong transition-all font-medium cursor-pointer text-sm"
          >
            <PencilSquareIcon className="h-4 w-4" />
            Edit
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsEditing(false)}
              className="cursor-pointer px-4 py-2 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 transition-all font-medium text-sm"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="cursor-pointer px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all font-medium text-sm"
            >
              Save Changes
            </button>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="p-6">
        {!isEditing ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 rounded-xl">
              <p className="text-xs font-medium text-slate-500 mb-1">Subject</p>
              <p className="text-slate-900 font-medium">{subject}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl">
              <p className="text-xs font-medium text-slate-500 mb-1">Grade</p>
              <p className="text-slate-900 font-medium">{getGradeDisplayName(grade)}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl">
              <p className="text-xs font-medium text-slate-500 mb-1">Teacher</p>
              <p className="text-slate-900 font-medium">{teacherName || '-'}</p>
            </div>
            {classData.course && (
              <div className="p-4 bg-slate-50 rounded-xl">
                <p className="text-xs font-medium text-slate-500 mb-1">Course</p>
                <p className="text-slate-900 font-medium">{classCourseLine(classData.course)}</p>
              </div>
            )}
            <div className="p-4 bg-slate-50 rounded-xl md:col-span-2">
              <p className="text-xs font-medium text-slate-500 mb-1">{classData.course?.span === 'full_year' ? 'Term now' : 'Term'}</p>
              <div className="flex items-center gap-2">
                <CalendarDaysIcon className="h-4 w-4 text-slate-400" />
                <p className="text-slate-900 font-medium">{termName || 'Not assigned'}</p>
                {currentTermData && (
                  <span className="text-sm text-slate-500">
                    ({showDay(currentTermData.startDate, { month: 'short', day: 'numeric' }, 'en-US')} - {showDay(currentTermData.endDate, { month: 'short', day: 'numeric', year: 'numeric' }, 'en-US')})
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={handleSave}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Subject</label>
                <input
                  required
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-black bg-slate-50 focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Grade</label>
                <select
                  required
                  value={editGrade}
                  onChange={(e) => {
                    setEditGrade(e.target.value as GradeValue)
                    // Another grade can't teach the same course.
                    setEditCourse((c) => ({ ...c, courseId: null }))
                  }}
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-black bg-slate-50 focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all cursor-pointer"
                >
                  <option value="" disabled>
                    Select grade
                  </option>
                  {gradeOptions.map((gradeOption) => (
                    <option key={gradeOption.value} value={gradeOption.value}>
                      {gradeOption.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Teacher Dropdown */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Teacher</label>
                {loadingTeachers ? (
                  <p className="text-slate-500 py-2">Loading teachers…</p>
                ) : (
                  <select
                    required
                    value={editTeacherId}
                    onChange={(e) => setEditTeacherId(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-black bg-slate-50 focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all cursor-pointer"
                  >
                    <option value="" disabled>
                      Select teacher
                    </option>
                    {leadChoices.map((t) => (
                      <option key={t.userId} value={t.userId}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Term Dropdown */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Term</label>
                {loadingTerms ? (
                  <p className="text-slate-500 py-2">Loading terms…</p>
                ) : (
                  <select
                    required
                    value={chosenTermId}
                    disabled={allYear}
                    onChange={(e) => setEditTermId(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-black bg-slate-50 focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all cursor-pointer"
                  >
                    <option value="" disabled>
                      Select term
                    </option>
                    {termChoices.map((t) => (
                      <option key={t.termId} value={t.termId}>
                        {t.name} ({t.academicYear})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            {highSchool && (
              <ClassCourseField
                id="edit-class-course"
                grade={editGrade}
                courses={courses}
                failed={coursesFailed}
                value={editCourse}
                currentId={classData.course?.courseId}
                onChange={setEditCourse}
              />
            )}
            {classData.course && !editCourse.courseId && (
              <p role="status" className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
                Without {classData.course.code}, this class stops counting toward its credits. Its work and marks stay.
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  )
}

export default ClassDetailsCard
