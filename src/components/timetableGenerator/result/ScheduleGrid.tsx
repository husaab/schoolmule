'use client'
// The week as the mockup draws it: a row for each start time and each break, a column for each day.
// With `onPick` and `onDrop` the lessons are buttons: drag one onto another, or click (or press
// Enter on) one and then the other. Escape lets go. Without them it is read only (the share page).
// After a keyboard swap (or its rollback) the lesson now in the slot the person acted on gets the
// focus back, so the keyboard never drops to the top of the page.

import { useEffect, useRef, type DragEvent, type KeyboardEvent } from 'react'
import { clock } from '@/lib/timetable/time'
import type { GridCell, GridLesson, ScheduleGridModel } from '@/lib/timetable/grid'
import { RESULT } from '../copy'

export interface ScheduleGridProps {
  model: ScheduleGridModel
  /** The lesson waiting for its partner. */
  selected?: string | null
  onPick?: (key: string) => void
  onDrop?: (from: string, to: string) => void
  onCancel?: () => void
  /** While a swap is being checked. */
  disabled?: boolean
}

const LESSON = 'flex min-h-14 flex-1 flex-col items-start justify-center gap-px rounded-[9px] px-2.5 py-1.5 text-left text-sm leading-snug'

export default function ScheduleGrid({ model, selected = null, onPick, onDrop, onCancel, disabled = false }: ScheduleGridProps) {
  const dragFrom = useRef<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // The slot ("day:start") of the last lesson picked with the keyboard; null after a pointer pick.
  const keySlot = useRef<string | null>(null)

  useEffect(() => {
    const slot = keySlot.current
    if (!slot || !box.current) return
    const active = document.activeElement
    // Only when the focused lesson went away with the change, never away from something else.
    if (active && active !== document.body) return
    box.current.querySelector<HTMLElement>(`[data-slot="${slot}"]`)?.focus()
  }, [model])
  const interactive = !!onPick && !!onDrop
  const columns = `minmax(64px, 92px) repeat(${model.days.length}, minmax(0, 1fr))`

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && selected) {
      e.stopPropagation()
      onCancel?.()
    }
  }

  const lesson = (l: GridLesson, dayLabel: string) => {
    const on = selected === l.key
    const label = `${RESULT.cell(l.title, dayLabel, clock(l.startMin), l.sub)}${on ? `, ${RESULT.picked}` : ''}`
    const body = (
      <>
        <span className="font-medium">{l.title}</span>
        {l.sub && <span className="text-xs opacity-85">{l.sub}</span>}
      </>
    )
    if (!interactive) {
      return (
        <div key={l.key} className={`${LESSON} ${l.colour}`} aria-label={label} role="group">
          {body}
        </div>
      )
    }
    // A div, not a <button>: Firefox won't drag a button.
    return (
      <div
        key={l.key}
        role="button"
        data-slot={`${l.day}:${l.startMin}`}
        tabIndex={disabled ? -1 : 0}
        draggable={!disabled}
        aria-pressed={on}
        aria-label={label}
        aria-disabled={disabled || undefined}
        onClick={() => {
          keySlot.current = null
          if (!disabled) onPick?.(l.key)
        }}
        onKeyDown={(e: KeyboardEvent) => {
          if (disabled || (e.key !== 'Enter' && e.key !== ' ')) return
          e.preventDefault()
          keySlot.current = `${l.day}:${l.startMin}`
          onPick?.(l.key)
        }}
        onDragStart={(e: DragEvent) => {
          keySlot.current = null
          dragFrom.current = l.key
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', l.key)
        }}
        onDragEnd={() => {
          dragFrom.current = null
        }}
        onDragOver={(e: DragEvent) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
        }}
        onDrop={(e: DragEvent) => {
          e.preventDefault()
          const from = dragFrom.current ?? e.dataTransfer.getData('text/plain')
          dragFrom.current = null
          if (from) onDrop?.(from, l.key)
        }}
        className={`${LESSON} ${l.colour} transition-[filter] hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 ${
          disabled ? 'cursor-wait' : 'cursor-grab'
        } ${on ? 'outline outline-[3px] outline-offset-1 outline-accent' : ''}`}
      >
        {body}
      </div>
    )
  }

  const cell = (c: GridCell, row: number, d: number, kind: 'lesson' | 'break') => {
    const place = { gridRow: `${row + 2} / span ${c.kind === 'lessons' ? c.span : 1}`, gridColumn: d + 2 }
    const key = `${row}:${d}`
    switch (c.kind) {
      case 'covered':
        return null
      case 'lessons':
        return (
          <div key={key} style={place} className="flex flex-col gap-1">
            {c.lessons.map((l) => lesson(l, model.days[d].label))}
          </div>
        )
      case 'break':
        return (
          <div key={key} style={place} className="flex min-h-[26px] items-center rounded-[7px] bg-amber-50 px-2.5 text-xs font-medium text-amber-900">
            {c.label}
          </div>
        )
      case 'free':
        return kind === 'lesson' ? (
          <div key={key} style={place} className="flex min-h-14 items-center rounded-[9px] border border-dashed border-slate-200 bg-white px-2.5 text-[13px] text-slate-400">
            {RESULT.free}
          </div>
        ) : (
          <div key={key} style={place} className="min-h-[26px]" aria-hidden />
        )
      case 'off':
        return <div key={key} style={place} className={`rounded-[9px] bg-slate-100 ${kind === 'lesson' ? 'min-h-14' : 'min-h-[26px]'}`} aria-hidden />
    }
  }

  return (
    <div ref={box} className="overflow-x-auto print:overflow-visible" onKeyDown={onKeyDown}>
      <div className="grid min-w-[640px] gap-[5px] print:min-w-0" style={{ gridTemplateColumns: columns }}>
        <span aria-hidden style={{ gridRow: 1, gridColumn: 1 }} />
        {model.days.map((day, d) => (
          <span key={day.iso} style={{ gridRow: 1, gridColumn: d + 2 }} className="px-2 py-1 text-[13px] font-medium text-slate-600">
            {day.label}
          </span>
        ))}
        {model.rows.map((row, r) => [
          <span
            key={`${row.key}-label`}
            style={{ gridRow: r + 2, gridColumn: 1 }}
            className="flex flex-col justify-center text-xs leading-tight text-slate-500"
          >
            <strong className="text-[13px] font-medium text-slate-900">{row.label}</strong>
            {row.time}
          </span>,
          ...row.cells.map((c, d) => cell(c, r, d, row.kind)),
        ])}
      </div>
    </div>
  )
}
