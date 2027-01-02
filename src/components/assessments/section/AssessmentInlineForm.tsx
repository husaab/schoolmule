// File: src/components/assessments/section/AssessmentInlineForm.tsx
'use client'

import React from 'react'
import { PlusIcon } from '@heroicons/react/24/outline'
import type { AssessmentPayload } from '@/services/types/assessment'
import Spinner from '@/components/Spinner'
import ChildRowEditor from './ChildRowEditor'
import MaxChangeDialog from './MaxChangeDialog'
import { useAssessmentForm, AssessmentMutation } from './useAssessmentForm'
import { countsTowardOptions, moveSummary } from '@/lib/assessmentGroups'

interface AssessmentInlineFormProps {
  mode: 'add' | 'edit'
  classId: string
  assessment?: AssessmentPayload
  allAssessments: AssessmentPayload[]
  onSuccess: (result: AssessmentMutation) => void
  onCancel: () => void
}

const fieldClass =
  'w-full border border-slate-200 rounded-xl px-4 py-2.5 text-black bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent transition-all'

/**
 * Inline add/edit form for an assessment (incl. "Multiple" parent + children).
 * Replaces the old stacked add/edit modals with an in-place editor. Editing an
 * assessment that isn't a category also offers "Counts toward" (on its own or
 * inside a category) and, when it counts on its own, "Make this a multiple
 * assessment".
 */
const AssessmentInlineForm: React.FC<AssessmentInlineFormProps> = ({
  mode,
  classId,
  assessment,
  allAssessments,
  onSuccess,
  onCancel,
}) => {
  const form = useAssessmentForm({ mode, classId, assessment, allAssessments, onSuccess })

  const parentPointsMissing =
    form.isParent && (!form.weightPoints || parseFloat(form.weightPoints) <= 0)
  // Regrouping is for an existing assessment that isn't a category.
  const regroupable = mode === 'edit' && !!assessment && !assessment.isParent
  // A part of a high school course's mark: its name and what it counts come from the course.
  const part = assessment?.coursePart ? assessment : null
  const towardOptions = regroupable || (form.course && mode === 'add') ? countsTowardOptions(allAssessments) : []
  const summary = regroupable && assessment ? moveSummary(allAssessments, assessment, form.countsToward) : null
  // An item inside a category: its points are set from the category's own Edit.
  const category = assessment?.parentAssessmentId
    ? allAssessments.find((a) => a.assessmentId === assessment.parentAssessmentId)
    : undefined

  return (
    <>
    <form
      onSubmit={form.handleSubmit}
      className="p-4 bg-white border-2 border-cyan-200 rounded-xl space-y-4 shadow-sm"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Name */}
        <div className={form.isParent ? 'sm:col-span-2' : ''}>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Name</label>
          <input
            required
            value={form.name}
            disabled={Boolean(part)}
            onChange={(e) => form.setName(e.target.value)}
            className={fieldClass}
            placeholder="e.g. Midterm Exam"
            autoFocus={!part}
          />
        </div>

        {/* Points toward final grade */}
        {part ? (
          <p className="self-end text-sm text-slate-600 sm:col-span-2">
            {Number(part.weightPoints) || 0}% of the mark, set by the course. A weight below only compares one piece of work with the others here.
          </p>
        ) : form.course ? (
          <div>
            <label htmlFor="assessment-weight" className="block text-sm font-medium text-slate-700 mb-1.5">Weight</label>
            <input
              id="assessment-weight"
              type="number"
              required
              value={form.weightPoints}
              onChange={(e) => form.setWeightPointsMirrored(e.target.value)}
              className={fieldClass}
              min={0}
              step={0.01}
            />
            <p className="text-xs text-slate-500 mt-1">Compared with the other work in the same part. 10 is usual; 20 counts twice as much.</p>
          </div>
        ) : category ? (
          <div>
            <p className="block text-sm font-medium text-slate-700 mb-1.5">Points toward final grade</p>
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-slate-700">
              {Number(form.weightPoints) || 0} of {category.name}&apos;s {Number(category.weightPoints) || 0}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Change how {category.name}&apos;s points are shared from its own Edit.
            </p>
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Points toward final grade
            </label>
            <input
              type="number"
              required
              value={form.weightPoints}
              onChange={(e) => form.setWeightPointsMirrored(e.target.value)}
              className={fieldClass}
              placeholder="e.g. 15"
              min={0}
              step={0.01}
            />
            <p className="text-xs text-slate-500 mt-1">
              How many points this assessment contributes to the final grade — all of a
              class&apos;s assessments together should total 100 points
            </p>
          </div>
        )}

        {/* Maximum score — standalone only */}
        {!form.isParent && (
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Maximum score</label>
            <input
              type="number"
              required
              value={form.maxScore}
              onChange={(e) => form.setMaxScoreTouchedValue(e.target.value)}
              className={fieldClass}
              placeholder="e.g. 40"
              min={0}
              step={0.01}
            />
            <p className="text-xs text-slate-500 mt-1">
              Total points possible (e.g., 40 for a test out of 40)
            </p>
          </div>
        )}

        {/* Date */}
        <div className={part ? 'hidden' : ''}>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Assessment Date
          </label>
          <input
            type="date"
            value={form.date}
            onChange={(e) => form.setDate(e.target.value)}
            className={fieldClass}
          />
          <p className="text-xs text-slate-500 mt-1">
            When was this assessment conducted? (optional)
          </p>
        </div>
      </div>

      {/* Counts toward: on its own, or inside a category (a multiple assessment) */}
      {towardOptions.length > 1 && !form.converting && (
        <div>
          <label htmlFor="assessment-counts-toward" className="block text-sm font-medium text-slate-700 mb-1.5">
            Counts toward
          </label>
          <select
            id="assessment-counts-toward"
            value={form.countsToward}
            onChange={(e) => form.setCountsToward(e.target.value)}
            className={`${fieldClass} cursor-pointer sm:max-w-md`}
          >
            {towardOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <p className={`text-xs mt-1 ${summary ? 'text-cyan-800' : 'text-slate-500'}`}>
            {summary ?? (form.course
              ? 'The part of the course’s mark it belongs to.'
              : 'Choose a category (a multiple assessment) to move it inside one. It keeps its points, so grades stay the same.')}
          </p>
        </div>
      )}

      {/* Multiple-assessment toggle: when adding, or for an assessment that counts on its own */}
      {((mode === 'add' && !form.course) || form.canConvert) && (
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.isParent}
            onChange={(e) => (mode === 'add' ? form.setIsParent(e.target.checked) : form.setMultiple(e.target.checked))}
            className="w-4 h-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 cursor-pointer"
          />
          <span className="text-sm font-medium text-slate-700">
            Make this a multiple assessment (grouped sub-assessments)
          </span>
        </label>
      )}
      {form.converting && assessment && (
        <p className="-mt-2 text-xs text-slate-500">
          &quot;{assessment.name}&quot; becomes the first item inside it, with its scores. Add more items
          below, then share the points between them.
        </p>
      )}

      {/* Warning if points not filled for multiple assessment */}
      {parentPointsMissing && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
          <p className="text-sm text-amber-800">
            Fill in &quot;Points toward final grade&quot; above before adding individual
            assessments.
          </p>
        </div>
      )}

      {/* Children editor */}
      {form.isParent && !parentPointsMissing && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-medium text-slate-700">Individual Assessments</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={form.addChild}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 cursor-pointer transition-colors"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                Add Individual
              </button>
              {form.activeChildren.length > 0 && (
                <button
                  type="button"
                  onClick={form.distributeEqually}
                  className="px-3 py-1.5 text-xs font-medium text-cyan-700 border border-cyan-200 rounded-lg hover:bg-cyan-50 cursor-pointer transition-colors"
                >
                  {form.course ? 'Count all equally' : 'Distribute points equally'}
                </button>
              )}
            </div>
          </div>

          {form.activeChildren.length === 0 ? (
            <div className="text-center py-6 text-slate-400 border-2 border-dashed border-slate-200 rounded-xl">
              <p className="text-sm">No individual assessments yet.</p>
              <p className="text-xs mt-1">Click &quot;Add Individual&quot; to create sub-assessments.</p>
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-2 border border-slate-100 rounded-xl p-2 bg-slate-50">
              {form.activeChildren.map((child, index) => (
                <ChildRowEditor
                  key={child.assessmentId}
                  child={child}
                  index={index}
                  onChange={form.updateChild}
                  onRemove={form.removeChild}
                  unit={form.course ? 'weight' : 'pts'}
                  canRemove={!(form.converting && child.assessmentId === assessment?.assessmentId)}
                />
              ))}
            </div>
          )}

          {form.childPointsError && (
            <p
              className={`text-xs ${
                form.childPointsError.includes('must not exceed')
                  ? 'text-red-600'
                  : 'text-amber-600'
              }`}
            >
              {form.childPointsError}
            </p>
          )}

          <p className="text-xs text-slate-500">
            {form.course
              ? 'Each one also needs a maximum score (how many points it is out of).'
              : 'Individual points should total the multiple assessment points. Each individual assessment also needs a maximum score (how many points it is out of).'}
          </p>
        </div>
      )}

      {form.maxError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {form.maxError}
        </p>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
        <button
          type="button"
          onClick={onCancel}
          disabled={form.submitting}
          className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl hover:bg-slate-200 transition-all font-medium cursor-pointer text-sm disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={form.submitting}
          className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-white rounded-xl hover:bg-accent-strong transition-all font-medium cursor-pointer text-sm disabled:opacity-50"
        >
          {form.submitting && <Spinner size="sm" />}
          {mode === 'add' ? 'Add Assessment' : 'Save Changes'}
        </button>
      </div>
    </form>
    <MaxChangeDialog changes={form.maxChanges} onKeep={form.keepMax} onConfirm={form.confirmMaxChange} />
    </>
  )
}

export default AssessmentInlineForm
