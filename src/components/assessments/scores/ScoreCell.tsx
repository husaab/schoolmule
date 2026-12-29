'use client'

// One editable score cell with four states:
//   blank   — empty dashed input, placeholder "—": not yet graded, no weight
//   graded  — a number (0 is a real 0)
//   missing — red "M" pill: counts as 0
//   excused — grey "Excused" pill: never counts
// A hover/focus "…" control switches between them (always shown on a touch
// screen), and clicking or tapping a pill opens the same menu, so a flag can
// always be cleared. On a focused cell `m` marks missing, `x` excuses, and
// Backspace/Delete on a pill clears it. Renders the <td> itself so the grids
// stay thin.
//
// Scores autosave (D17): every keystroke reports the clamped value through
// onValue, and leaving the cell (blur, Enter, Tab, an arrow key) calls
// onCommit so the save goes out at once. A cell whose save failed is
// outlined until Retry succeeds.
//
// On a turn-in column (an assignment or quiz, spec D3) the grid's classwork
// layer marks the cell (`mark`, Teacher-Grades board): a draft only the
// teacher sees is grey and italic, work turned in with no grade yet reads
// "In" in cyan, and work past due with nothing turned in gets a rose dot.
//
// A modified mark (`modified`) keeps its number: the cell is tinted violet with
// a small MOD tag. A Missing or Excused pill wins over it. Right-clicking a cell
// opens the same menu as the "…".

import React, { KeyboardEvent, useRef, useState } from 'react'
import { inputClass } from '@/components/shared/modalKit'
import type { ScoreStatus } from '@/lib/gradeEngine'
import { clampScoreInput, type CellValue } from '@/lib/scoreAutosaveQueue'
import StatusControl, { StatsLeftOutMark, type StatsLeftOutControl } from './StatusControl'
import type { ModifiedCellControl } from './useModifiedMarks'

interface ScoreCellProps {
  /** DOM id used by useScoreGridNav to move focus (input or pill). */
  inputId: string
  /** Accessible name, e.g. "Student A score for Quiz 1". */
  label: string
  /** What the cell shows (the newest local value, else the saved one); null is blank. */
  value: CellValue
  maxScore: number
  status: ScoreStatus
  /** This cell's status round trip is in flight. */
  isToggling: boolean
  /** Some cell's round trip is in flight, so no second one may start. */
  toggleDisabled: boolean
  /** The typed score, clamped to [0, maxScore]; null when the cell is emptied. */
  onValue: (value: CellValue) => void
  /** The teacher left the cell: save now. */
  onCommit: () => void
  /** This cell's last save failed. */
  failed?: boolean
  onSetStatus: (status: ScoreStatus) => void
  /** Arrow-key navigation; receives keys the cell did not handle itself. */
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void
  className?: string
  /** Rendered in the top-left corner, e.g. the parent-conversation chip. */
  corner?: React.ReactNode
  /** The classwork layer's marks for a turn-in column. */
  mark?: ScoreCellMark
  /** "Leave out of the class average" in the menu (the gradebook's grid only). */
  statsLeftOut?: StatsLeftOutControl
  /** Mark as modified in the menu, and how the cell shows it. */
  modified?: ModifiedCellControl
  /** The class's main grid: every score in a box of its own, so it reads as something to type in. The column's name says what it is out of. */
  quiet?: boolean
}

export interface ScoreCellMark {
  /** The value is a draft: only the teacher sees it until Publish. */
  draft?: boolean
  /** Turned in, not graded yet: a blank cell reads "In". */
  turnedIn?: boolean
  /** Turned in late. */
  late?: boolean
  /** Past due with nothing turned in (nothing is written): a rose dot. */
  derivedMissing?: boolean
}

// The input's own colours, swapped (not stacked) so a mark always wins.
const BASE_TONE = { bg: 'bg-slate-50', text: 'text-slate-900', placeholder: 'placeholder:text-slate-400' }
const DRAFT_TONE = { bg: 'bg-slate-100', text: 'text-slate-500 italic', placeholder: 'placeholder:text-slate-400' }
const IN_TONE = { bg: 'bg-cyan-100', text: 'text-cyan-800', placeholder: 'placeholder:text-cyan-800' }
const MODIFIED_TONE = { bg: 'bg-violet-50', text: 'text-violet-800', placeholder: 'placeholder:text-slate-400' }
// Scores read at a glance in a wide grid (UX review E1): a larger figure than the form inputs.
const cellInputClass = inputClass.replace('text-sm', 'text-base font-medium')
const QUIET_INPUT = '!h-(--score-h,2rem) !rounded-md !px-1 !py-0 !text-sm text-center tabular-nums hover:border-slate-400'
// A white box with a line around it: grey on grey didn't look like somewhere to type.
const QUIET_BOX = '!border-slate-300 !bg-white focus:!border-transparent'
const toned = (tone: typeof BASE_TONE) =>
  cellInputClass.replace(BASE_TONE.bg, tone.bg).replace(BASE_TONE.text, tone.text).replace(BASE_TONE.placeholder, tone.placeholder)

export const pillClass: Record<Exclude<ScoreStatus, 'graded'>, string> = {
  missing: 'bg-rose-100 text-rose-700 ring-rose-200',
  excused: 'bg-slate-100 text-slate-500 ring-slate-200',
}

/** Shortcut keys shared by the input and the pills. Returns true when handled. */
const statusShortcut = (e: KeyboardEvent<HTMLElement>, onSetStatus: (s: ScoreStatus) => void): boolean => {
  if (e.metaKey || e.ctrlKey || e.altKey) return false
  if (e.key === 'm' || e.key === 'M') {
    e.preventDefault()
    onSetStatus('missing')
    return true
  }
  if (e.key === 'x' || e.key === 'X') {
    e.preventDefault()
    onSetStatus('excused')
    return true
  }
  return false
}

// Keys that leave the cell; the save goes out before focus moves.
const LEAVE_KEYS = new Set(['Enter', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

const ScoreCell: React.FC<ScoreCellProps> = ({
  inputId,
  label,
  value,
  maxScore,
  status,
  isToggling,
  toggleDisabled,
  onValue,
  onCommit,
  failed = false,
  onSetStatus,
  onKeyDown,
  className = '',
  corner,
  mark,
  statsLeftOut,
  modified,
  quiet = false,
}) => {
  const isDraft = Boolean(mark?.draft)
  const showsModified = Boolean(modified?.effective) && status === 'graded'
  const isIn = Boolean(mark?.turnedIn) && value == null
  const pastDue = Boolean(mark?.derivedMissing) && value == null && status === 'graded'
  // Saved before a lower maximum was refused: it counts for more than full marks.
  const aboveMax = value != null && status === 'graded' && Number(value) > maxScore
  const guarded = (next: ScoreStatus) => {
    if (toggleDisabled) return
    onSetStatus(next)
  }
  // The pill opens the "…" menu too: the corner control is hidden until hover
  // or focus, which a phone or tablet never gives a tapped pill.
  const [menuOpen, setMenuOpen] = useState(false)
  const pillRef = useRef<HTMLButtonElement>(null)

  // An open menu lifts its cell over the grid's frozen header row and pinned columns.
  return (
    <td
      className={`group relative px-2 has-[[aria-expanded=true]]:z-50 ${quiet ? '' : 'py-1.5 text-center'} ${className}`}
      onContextMenu={(e) => {
        if (toggleDisabled || isToggling || window.getSelection()?.toString()) return
        e.preventDefault()
        setMenuOpen(true)
      }}
    >
      <StatusControl
        label={label}
        status={status}
        busy={isToggling}
        disabled={toggleDisabled}
        onSetStatus={onSetStatus}
        open={menuOpen}
        onOpenChange={setMenuOpen}
        triggerRef={pillRef}
        statsLeftOut={statsLeftOut}
        modified={modified}
      />
      {corner}
      {statsLeftOut?.state === 'assessment' && <StatsLeftOutMark />}

      {status !== 'graded' ? (
        <div className={`flex items-center ${quiet ? '' : 'justify-center'}`}>
          <button
            ref={pillRef}
            type="button"
            id={inputId}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`${label}: ${status === 'missing' ? 'missing, counts as 0' : 'excused, not counted'}. Change or clear`}
            title={
              (status === 'missing'
                ? 'Missing — counts as 0. Click to change or clear.'
                : 'Excused — not counted. Click to change or clear.') + (isDraft ? ' A draft: only you see it until you publish.' : '')
            }
            onClick={() => {
              if (!toggleDisabled && !isToggling) setMenuOpen(!menuOpen)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' || e.key === 'Delete') {
                e.preventDefault()
                guarded('graded')
                return
              }
              if (statusShortcut(e, guarded)) return
              onKeyDown(e)
            }}
            className={`cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold ring-1 ring-inset hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 pointer-coarse:px-3 pointer-coarse:py-1.5 ${pillClass[status]} ${isDraft ? 'italic' : ''}`}
          >
            {status === 'missing' ? 'M' : 'Excused'}
          </button>
        </div>
      ) : (
        <div className={`flex items-center gap-1 ${quiet ? '' : 'justify-center'}`}>
          <div className={`relative ${quiet ? 'w-16 rounded-md' : 'w-[4.5rem] rounded-xl'} ${failed ? 'ring-2 ring-rose-400' : ''}`}>
            <input
              id={inputId}
              type="number"
              min="0"
              max={maxScore}
              step="1"
              aria-label={isIn ? `${label} (turned in${mark?.late ? ' late' : ''}, not graded yet)` : isDraft && value != null ? `${label} (draft)` : showsModified ? `${label} (modified)` : label}
              aria-invalid={failed || aboveMax || undefined}
              className={`${isIn ? toned(IN_TONE) : isDraft && value != null ? toned(DRAFT_TONE) : showsModified ? toned(MODIFIED_TONE) : cellInputClass} ${quiet ? QUIET_INPUT : 'text-center'} ${quiet && !isIn && !isDraft && !showsModified && !failed && !aboveMax ? QUIET_BOX : ''} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
                value == null && !isIn ? 'border-dashed' : ''
              } ${failed ? 'border-rose-300' : ''} ${aboveMax && !failed ? '!border-rose-400 !bg-white !text-rose-700' : ''}`}
              value={value ?? ''}
              onChange={(e) => onValue(clampScoreInput(e.target.value, maxScore))}
              onBlur={onCommit}
              onKeyDown={(e) => {
                if (statusShortcut(e, guarded)) return
                if (LEAVE_KEYS.has(e.key)) onCommit()
                onKeyDown(e)
              }}
              onKeyPress={(e) => {
                // Digits and a decimal point only; navigation keys pass through.
                if (!/[0-9.]/.test(e.key)) e.preventDefault()
              }}
              placeholder={isIn ? 'In' : '—'}
              title={
                failed
                  ? "This score didn't save. Use Retry above the grid."
                  : aboveMax
                  ? `Above the maximum of ${maxScore}`
                  : isIn
                    ? `Turned in${mark?.late ? ' late' : ''}, not graded yet`
                    : isDraft && value != null
                      ? "A draft: only you see it until you publish"
                      : pastDue
                        ? 'Past due, nothing turned in'
                        : value == null
                          ? 'Not yet graded — carries no weight'
                          : undefined
              }
            />
            {showsModified && (
              <span
                className="absolute -bottom-1.5 -left-1.5 rounded bg-violet-600 px-1 text-[9px] font-bold leading-[13px] text-white"
                title={`Modified${modified?.label ? `: ${modified.label}` : ''}. Counts in the student's grade, not this column's class average.`}
              >
                MOD
              </span>
            )}
          </div>
          {!quiet && <span className="text-sm text-slate-500">/{maxScore}</span>}
          {pastDue && (
            <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-rose-600" title="Past due, nothing turned in" aria-hidden="true" />
          )}
        </div>
      )}
    </td>
  )
}

export default ScoreCell
