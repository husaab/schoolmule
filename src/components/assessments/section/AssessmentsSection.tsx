// File: src/components/assessments/section/AssessmentsSection.tsx
'use client'

import React, { useEffect, useState } from 'react'
import { getAssessmentsByClass } from '@/services/classService'
import type { AssessmentPayload } from '@/services/types/assessment'
import Spinner from '@/components/Spinner'
import {
    ClipboardDocumentListIcon,
  PlusIcon,
} from '@heroicons/react/24/outline'
import AssessmentRow from './AssessmentRow'
import AssessmentInlineForm from './AssessmentInlineForm'
import AssessmentDeleteInlineConfirm from './AssessmentDeleteInlineConfirm'
import TotalPointsBanner from './TotalPointsBanner'
import type { AssessmentMutation } from './useAssessmentForm'
import { mergeAssessmentMutation } from '@/lib/assessmentMutation'
import GroupHeading from '@/components/shared/GroupHeading'
import { isCourseGradebook } from '@/lib/assessmentGroups'

interface AssessmentsSectionProps {
  classId: string
  /** Notified after any successful add/edit/delete — lets a host page refresh its own data */
  onMutated?: () => void
  /** Open the add form (Grades → "Create assessment"); onAddOpened fires once it is open. */
  openAdd?: boolean
  onAddOpened?: () => void
}

type RowMode =
  | { kind: 'view' }
  | { kind: 'editing'; assessmentId: string }
  | { kind: 'deleting'; assessmentId: string }

/**
 * The primary assessment editor for standard-grade classes: inline add/edit/
 * delete directly in the list (no stacked modals).
 */
const AssessmentsSection: React.FC<AssessmentsSectionProps> = ({ classId, onMutated, openAdd = false, onAddOpened }) => {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [assessments, setAssessments] = useState<AssessmentPayload[]>([])
  const [assessLoading, setAssessLoading] = useState(true)
  const [assessError, setAssessError] = useState<string | null>(null)
  const [searchAssess, setSearchAssess] = useState('')
  const [weightSort, setWeightSort] = useState<'asc' | 'desc'>('asc')

  // Only one row may be edited/deleted at a time; the add composer excludes both
  const [rowMode, setRowMode] = useState<RowMode>({ kind: 'view' })
  const [composerOpen, setComposerOpen] = useState(openAdd)

  // An "add" request from the host opens the composer (adjusted while
  // rendering, so it also works when the section is already on screen).
  const [handledOpenAdd, setHandledOpenAdd] = useState(openAdd)
  if (openAdd !== handledOpenAdd) {
    setHandledOpenAdd(openAdd)
    if (openAdd) {
      setComposerOpen(true)
      setRowMode({ kind: 'view' })
      setIsCollapsed(false)
    }
  }
  // The request is one-shot: tell the host so it can clear it.
  useEffect(() => {
    if (openAdd) onAddOpened?.()
  }, [openAdd, onAddOpened])

  const fetchAssessments = async () => {
    try {
      const res = await getAssessmentsByClass(classId)
      if (res.status === 'success') {
        setAssessments(res.data)
        setAssessError(null)
      } else {
        setAssessError(res.message || 'Failed to load assessments')
      }
    } catch (err) {
      console.error('Error fetching assessments:', err)
      setAssessError('Error fetching assessments')
    } finally {
      setAssessLoading(false)
    }
  }

  useEffect(() => {
    setAssessLoading(true)
    fetchAssessments()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId])

  // Single reconciliation point for every mutation (add/edit/delete)
  const applyMutation = ({ updated, deletedIds, needsRefetch }: AssessmentMutation) => {
    setAssessments((prev) => mergeAssessmentMutation(prev, { updated, deletedIds }))
    setRowMode({ kind: 'view' })
    setComposerOpen(false)
    // Safety net after multi-request parent edits — soft re-sync, errors swallowed
    if (needsRefetch) {
      fetchAssessments().catch(() => {})
    }
    onMutated?.()
  }

  const openComposer = () => {
    setComposerOpen(true)
    setRowMode({ kind: 'view' })
  }

  const filteredAssessments = assessments
    .filter((a) => a.name.toLowerCase().includes(searchAssess.toLowerCase()))
    .sort((a, b) => {
      const aPoints = a.weightPoints || a.weightPercent || 0
      const bPoints = b.weightPoints || b.weightPercent || 0
      return weightSort === 'asc' ? aPoints - bPoints : bPoints - aPoints
    })

  const topLevelAssessments = filteredAssessments.filter((a) => !a.parentAssessmentId)

  const totalPoints = assessments
    .filter((a) => !a.parentAssessmentId)
    .reduce((sum, a) => sum + Number(a.weightPoints || a.weightPercent || 0), 0)

  // A high school course's class: the course says what its categories count.
  const course = isCourseGradebook(assessments)
  const editingBusy = rowMode.kind !== 'view' || composerOpen

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
      {/* Section Header */}
      <GroupHeading
        label="Assessments"
        count={`${assessments.filter((a) => (course ? !a.coursePart : !a.parentAssessmentId)).length} total`}
        collapsed={isCollapsed}
        onToggle={() => setIsCollapsed((prev) => !prev)}
        className="px-4"
      />

      {!isCollapsed && (
        <div>
          {/* Controls: Search / Sort / Add */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-6 py-4 border-b border-slate-100 bg-slate-50">
            <input
              type="text"
              placeholder="Search assessments…"
              value={searchAssess}
              onChange={(e) => setSearchAssess(e.target.value)}
              className="flex-1 px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent bg-white text-black"
            />

            <select
              value={weightSort}
              onChange={(e) => setWeightSort(e.target.value as 'asc' | 'desc')}
              className="w-full sm:w-40 px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent bg-white text-black cursor-pointer"
            >
              <option value="asc">Points ↑</option>
              <option value="desc">Points ↓</option>
            </select>

            <button
              onClick={openComposer}
              disabled={composerOpen}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all font-medium cursor-pointer text-sm whitespace-nowrap disabled:opacity-50"
            >
              <PlusIcon className="h-4 w-4" />
              Add Assessment
            </button>
          </div>

          {/* Total Points Banner */}
          {course ? (
            <p className="border-b border-line px-6 py-3 text-sm text-slate-600">
              The course sets how the mark is made up, so the parts below always add up to 100%. Add your work inside them.
            </p>
          ) : (
            <TotalPointsBanner totalPoints={totalPoints} />
          )}

          {/* Add composer */}
          {composerOpen && (
            <div className="px-6 pt-6">
              <AssessmentInlineForm
                key={course ? 'course' : 'class'}
                mode="add"
                classId={classId}
                allAssessments={assessments}
                onSuccess={applyMutation}
                onCancel={() => setComposerOpen(false)}
              />
            </div>
          )}

          {/* Assessment List */}
          <div className="p-6 space-y-3">
            {assessLoading ? (
              <div className="flex justify-center py-8">
                <Spinner size="md" />
              </div>
            ) : assessError ? (
              <p className="text-red-600 text-center py-4">{assessError}</p>
            ) : topLevelAssessments.length === 0 && !composerOpen ? (
              <div className="text-center py-8">
                <div className="w-12 h-12 mx-auto mb-3 bg-slate-100 rounded-full flex items-center justify-center">
                  <ClipboardDocumentListIcon className="h-6 w-6 text-slate-400" />
                </div>
                <p className="text-slate-500 mb-4">No assessments yet.</p>
                <button
                  onClick={openComposer}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-all font-medium cursor-pointer text-sm"
                >
                  <PlusIcon className="h-4 w-4" />
                  Add your first assessment
                </button>
              </div>
            ) : (
              topLevelAssessments.map((a) => {
                const childAssessments = a.isParent
                  ? assessments
                      .filter((child) => child.parentAssessmentId === a.assessmentId)
                      .sort((x, y) => (x.sortOrder || 0) - (y.sortOrder || 0))
                  : []

                if (rowMode.kind === 'editing' && rowMode.assessmentId === a.assessmentId) {
                  return (
                    <AssessmentInlineForm
                      key={a.assessmentId}
                      mode="edit"
                      classId={classId}
                      assessment={a}
                      allAssessments={assessments}
                      onSuccess={applyMutation}
                      onCancel={() => setRowMode({ kind: 'view' })}
                    />
                  )
                }

                if (rowMode.kind === 'deleting' && rowMode.assessmentId === a.assessmentId) {
                  return (
                    <AssessmentDeleteInlineConfirm
                      key={a.assessmentId}
                      assessment={a}
                      onDeleted={(deletedId) =>
                        applyMutation({
                          updated: [],
                          deletedIds: [deletedId],
                          needsRefetch: false,
                        })
                      }
                      onCancel={() => setRowMode({ kind: 'view' })}
                    />
                  )
                }

                // An item inside this category being edited: its form shows in place of its row.
                const editingChild =
                  rowMode.kind === 'editing'
                    ? childAssessments.find((child) => child.assessmentId === rowMode.assessmentId)
                    : undefined

                return (
                  <AssessmentRow
                    key={a.assessmentId}
                    assessment={a}
                    childAssessments={childAssessments}
                    course={course}
                    onEdit={() => {
                      setRowMode({ kind: 'editing', assessmentId: a.assessmentId })
                      setComposerOpen(false)
                    }}
                    onEditChild={(child) => {
                      setRowMode({ kind: 'editing', assessmentId: child.assessmentId })
                      setComposerOpen(false)
                    }}
                    childEditor={
                      editingChild
                        ? {
                            assessmentId: editingChild.assessmentId,
                            form: (
                              <AssessmentInlineForm
                                mode="edit"
                                classId={classId}
                                assessment={editingChild}
                                allAssessments={assessments}
                                onSuccess={applyMutation}
                                onCancel={() => setRowMode({ kind: 'view' })}
                              />
                            ),
                          }
                        : null
                    }
                    onDelete={() => {
                      setRowMode({ kind: 'deleting', assessmentId: a.assessmentId })
                      setComposerOpen(false)
                    }}
                    actionsDisabled={editingBusy}
                  />
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default AssessmentsSection
