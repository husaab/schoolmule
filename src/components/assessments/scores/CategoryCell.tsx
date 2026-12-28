'use client'

// A category (multiple-assessment) roll-up cell: "earned/points" when any
// item inside is counted, "—" when nothing is graded yet, "Excused" when every
// item is excused. Its "…" control applies a status to the whole category.
// Clicking anywhere in the cell (or Enter on its button) opens the category
// window, where the items inside are scored. Words by the score say what
// is inside (D15, UX review E1): "Missing work" when anything is missing
// (flagged, or classwork past due), else "To grade" when classwork inside is
// turned in or holds a draft, waiting for the teacher. In the category window
// the score is large and coloured by band; in the class's grid (`quiet`) it is
// a plain number in a box with an arrow: it opens, where a score's box is typed in.

import React, { useState } from 'react'
import { ChevronRightIcon } from '@heroicons/react/20/solid'
import type { AssessmentResult, CellState, ScoreStatus } from '@/lib/gradeEngine'
import type { CategoryDot } from '@/lib/gridOverlay'
import { categoryFlag, scoreTone } from '@/lib/gradesLayout'
import StatusControl, { StatsLeftOutMark, type StatsLeftOutControl } from './StatusControl'
import { pillClass } from './ScoreCell'
import type { ModifiedCellControl } from './useModifiedMarks'

interface CategoryCellProps {
  /** Accessible name, e.g. "Student A score for Unit tests". */
  label: string
  /** From computeAssessmentForStudent for the category assessment. */
  result: AssessmentResult
  /** Cell state of each item inside the category, so "all missing" can be cleared. */
  childStates?: CellState[]
  isToggling: boolean
  toggleDisabled: boolean
  onSetStatus: (status: ScoreStatus) => void
  /** Opens the category window. */
  onClick?: () => void
  /** A score inside this category failed to save. */
  failed?: boolean
  /** The classwork layer's dot; without it, a flagged-missing item inside still shows the rose dot. */
  dot?: CategoryDot
  className?: string
  title?: string
  /** The class's main grid: a plain number in a box, with the words beside it. The column's name says what it is out of. */
  quiet?: boolean
  /** "Leave out of the class average" in the menu (the gradebook's grid only). */
  statsLeftOut?: StatsLeftOutControl
  /** Mark as modified in the menu: it marks each item inside. */
  modified?: ModifiedCellControl
}

/**
 * The category's own status as the control sees it: excused when every item
 * is excused, missing when every counted item is flagged missing (so "Clear
 * status" is offered), otherwise graded.
 */
export const categoryStatus = (result: AssessmentResult, childStates: CellState[] = []): ScoreStatus => {
  if (result.state === 'excused') return 'excused'
  const counted = childStates.filter((st) => st === 'graded' || st === 'missing')
  if (counted.length > 0 && counted.every((st) => st === 'missing')) return 'missing'
  return 'graded'
}

const CategoryCell: React.FC<CategoryCellProps> = ({
  label,
  result,
  childStates = [],
  isToggling,
  toggleDisabled,
  onSetStatus,
  onClick,
  failed = false,
  dot,
  className = '',
  title,
  quiet = false,
  statsLeftOut,
  modified,
}) => {
  const [menuOpen, setMenuOpen] = useState(false)
  const excused = result.state === 'excused'
  const gradedChildren = childStates.filter((st) => st === 'graded').length
  // Something inside is flagged missing (counts as 0): the board's rose dot.
  const shownDot: CategoryDot = dot !== undefined ? dot : childStates.includes('missing') ? 'missing' : null
  const flag = categoryFlag(shownDot)
  const earned = result.isCounted && result.pct != null ? (result.pct / 100) * result.weight : null
  const score = excused ? (
    <span className={`inline-block rounded-lg px-2 py-1 text-xs font-semibold ring-1 ring-inset ${pillClass.excused}`}>
      Excused
    </span>
  ) : quiet ? (
    <span
      className={`inline-flex h-(--score-h,2rem) w-16 items-center justify-center gap-0.5 rounded-md border border-slate-300 bg-slate-50 pl-1 text-sm font-medium tabular-nums transition-colors group-hover:border-slate-400 group-hover:bg-white ${earned != null ? 'text-slate-900' : 'border-dashed text-slate-400'}`}
      title={earned != null ? undefined : 'Nothing graded yet'}
    >
      {earned != null ? earned.toFixed(1) : '—'}
      <ChevronRightIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
    </span>
  ) : earned != null ? (
    <span className="inline-flex items-baseline gap-1 tabular-nums">
      <span className={`font-display text-lg font-semibold ${scoreTone(result.pct)}`}>{earned.toFixed(1)}</span>
      <span className="text-sm text-slate-500">/ {result.weight}</span>
    </span>
  ) : (
    <span className="inline-block px-2 py-1 text-base text-slate-400" title="Nothing graded yet">
      —
    </span>
  )
  const value = (
    <span className={`inline-flex items-center ${quiet ? 'gap-2' : 'flex-col gap-0.5 px-1'}`}>
      {score}
      {flag && <span className={`whitespace-nowrap text-xs font-medium ${flag.className}`}>{flag.text}</span>}
      {modified?.effective && <span className="text-xs font-medium text-violet-700">Includes modified</span>}
    </span>
  )
  // An open menu lifts its cell over the grid's frozen header row and pinned columns.
  return (
    <td
      className={`group relative px-2 has-[[aria-expanded=true]]:z-50 ${quiet ? 'pointer-coarse:pr-10' : 'py-2 text-center'} ${onClick ? 'cursor-pointer' : ''} ${failed ? 'ring-2 ring-inset ring-rose-400' : ''} ${className}`}
      onClick={onClick}
      onContextMenu={(e) => {
        if (toggleDisabled || isToggling || window.getSelection()?.toString()) return
        e.preventDefault()
        setMenuOpen(true)
      }}
      title={failed ? "A score in this category didn't save. Use Retry above the grid." : title}
    >
      <StatusControl
        label={label}
        status={categoryStatus(result, childStates)}
        busy={isToggling}
        disabled={toggleDisabled}
        onSetStatus={onSetStatus}
        confirmMissing={
          gradedChildren > 0
            ? `Mark all ${childStates.length} items missing? ${gradedChildren} entered score${gradedChildren === 1 ? '' : 's'} will be cleared and count as 0.`
            : undefined
        }
        statsLeftOut={statsLeftOut}
        modified={modified}
        open={menuOpen}
        onOpenChange={setMenuOpen}
      />
      {statsLeftOut?.state === 'assessment' && <StatsLeftOutMark />}
      {onClick ? (
        <button
          type="button"
          aria-label={`${label}: open the category`}
          onClick={(e) => {
            e.stopPropagation()
            onClick()
          }}
          className="cursor-pointer rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          {value}
        </button>
      ) : (
        value
      )}
    </td>
  )
}

export default CategoryCell
