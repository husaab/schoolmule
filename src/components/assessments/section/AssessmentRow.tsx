// File: src/components/assessments/section/AssessmentRow.tsx
'use client'

import React, { type ReactNode } from 'react'
import { PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline'
import type { AssessmentPayload } from '@/services/types/assessment'
import { worthWords } from '@/lib/assessmentGroups'

interface AssessmentRowProps {
  assessment: AssessmentPayload
  childAssessments: AssessmentPayload[]
  onEdit: () => void
  onDelete: () => void
  /** Dim + disable actions while another row is being edited */
  actionsDisabled: boolean
  /** Edit one item inside this category (name, max score, date, where it counts). */
  onEditChild: (child: AssessmentPayload) => void
  /** The item being edited and its form, shown in place of its row. */
  childEditor?: { assessmentId: string; form: ReactNode } | null
  /** A high school course's class: categories are parts of its mark, and work has a weight among the others. */
  course?: boolean
}

/** Read-only row for a parent or standalone assessment, with its children below. */
const AssessmentRow: React.FC<AssessmentRowProps> = ({
  assessment: a,
  childAssessments,
  onEdit,
  onDelete,
  actionsDisabled,
  onEditChild,
  childEditor,
  course = false,
}) => {
  return (
    <div className="space-y-2">
      {/* Parent/Standalone Assessment */}
      <div
        className={`flex items-center justify-between p-4 rounded-xl border transition-all ${
          a.isParent
            ? 'bg-blue-50 border-blue-100 hover:bg-blue-100'
            : 'bg-slate-50 border-slate-100 hover:bg-slate-100'
        }`}
      >
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <p className="font-medium text-slate-900">{a.name}</p>
            {a.isParent && !a.coursePart && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-blue-100 text-blue-700">
                Multiple
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
            <span className="font-medium text-slate-700">
              {worthWords(a, course)}
            </span>
            {a.maxScore && !a.isParent && <span>Max: {a.maxScore}</span>}
            {!a.coursePart && <span>{a.date ? a.date.split('T')[0] : 'No date'}</span>}
            {a.isParent && childAssessments.length > 0 && (
              <span className="text-blue-600">
                {childAssessments.length} {course ? 'assessment' : 'sub-assessment'}{childAssessments.length !== 1 ? 's' : ''}
              </span>
            )}
            {a.coursePart && childAssessments.length === 0 && <span>Nothing in it yet</span>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onEdit}
            disabled={actionsDisabled}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-accent text-white rounded-lg hover:bg-accent-strong transition-colors cursor-pointer text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <PencilSquareIcon className="w-4 h-4" />
            Edit
          </button>
          {!a.coursePart && (
            <button
              onClick={onDelete}
              disabled={actionsDisabled}
              className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title={a.isParent ? 'Delete parent and all child assessments' : 'Delete assessment'}
            >
              <TrashIcon className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Child Assessments */}
      {a.isParent && childAssessments.length > 0 && (
        <div className="ml-6 space-y-1">
          {childAssessments.map((child) =>
            childEditor?.assessmentId === child.assessmentId ? (
              <div key={child.assessmentId}>{childEditor.form}</div>
            ) : (
              <div
                key={child.assessmentId}
                className="flex items-center justify-between p-3 bg-white border border-slate-100 rounded-lg"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-300">└─</span>
                    <p className="font-medium text-slate-700 text-sm">{child.name}</p>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-500">
                      Individual
                    </span>
                  </div>
                  <div className="flex items-center gap-4 ml-6 mt-1 text-xs text-slate-400">
                    <span>{worthWords(child, course)}</span>
                    {child.maxScore && <span>Max: {child.maxScore}</span>}
                    <span>{child.date ? child.date.split('T')[0] : 'No date'}</span>
                  </div>
                </div>
                <button
                  onClick={() => onEditChild(child)}
                  disabled={actionsDisabled}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-cyan-700 border border-cyan-200 rounded-lg hover:bg-cyan-50 transition-colors cursor-pointer text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                  title={course ? 'Edit, or move it to another part of the mark' : 'Edit, or move it into another category or out on its own'}
                >
                  <PencilSquareIcon className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>
            )
          )}
        </div>
      )}
    </div>
  )
}

export default AssessmentRow
