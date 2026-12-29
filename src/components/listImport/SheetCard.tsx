'use client'

// One sheet of what was dropped: what it holds, where each column goes, how
// its grades were read, and its first rows. Everything can be changed.

import { useId, useState } from 'react'
import { ChevronDownIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Segmented from '@/components/shared/Segmented'
import { selectClass } from '@/components/shared/modalKit'
import {
  DONT_BRING_IN, KIND_CHOICES, columnName, columnNote, fieldGroups, fieldLabel, FIELDS, lookTwice, mappingOf, readings,
  sampleOf, sheetSays, unsureColumns, valueChoices, withReading, type Reading,
} from '@/lib/listImport'
import type { ImportColumn, ImportKind, ImportSheet, SheetPatch } from '@/services/types/listImport'

const select = `${selectClass} py-2`
const unsure = 'border-amber-400 bg-amber-50'
const headCell = 'px-4 py-2 text-left text-xs font-medium text-slate-500'

const rowsLabel = (n: number) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'row' : 'rows'}`

function GoesTo({ kind, column, disabled, onChange }: { kind: ImportKind; column: ImportColumn; disabled: boolean; onChange: (field: string | null) => void }) {
  const doubtful = lookTwice(column)
  const known = column.mappedTo === null || FIELDS[kind].some((f) => f.key === column.mappedTo)
  const options = fieldGroups(kind).map(({ label, fields }) => {
    const list = fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)
    return label ? <optgroup key={label} label={label}>{list}</optgroup> : list
  })
  return (
    <>
      <select
        aria-label={`${columnName(column)} goes to`}
        value={column.mappedTo ?? ''}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value || null)}
        className={`${select} ${doubtful ? unsure : column.mappedTo === null ? 'text-slate-500' : ''}`}
      >
        <option value="">{DONT_BRING_IN}</option>
        {options}
        {!known && <option value={column.mappedTo ?? ''}>{fieldLabel(kind, column.mappedTo ?? '')}</option>}
      </select>
      {doubtful && <p className="mt-1 text-xs font-medium text-amber-800">We’re not sure about this one</p>}
    </>
  )
}

function Columns({ sheet, kind, disabled, onChange }: { sheet: ImportSheet; kind: ImportKind; disabled: boolean; onChange: (patch: SheetPatch) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] table-fixed text-sm">
        <thead className="border-b border-line">
          <tr>
            <th scope="col" className={`w-[34%] ${headCell}`}>Column in your file</th>
            <th scope="col" className={`w-[30%] ${headCell}`}>What’s in it</th>
            <th scope="col" className={headCell}>Goes to</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sheet.columns.map((column) => (
            <tr key={column.index}>
              <th scope="row" className="break-words px-4 py-2.5 text-left font-medium text-slate-900">{columnName(column)}</th>
              <td className="px-4 py-2.5 text-slate-600">{columnNote(column)}</td>
              <td className="px-4 py-2">
                <GoesTo
                  kind={kind}
                  column={column}
                  disabled={disabled}
                  onChange={(field) => onChange({ mapping: { ...mappingOf(sheet.columns), [column.index]: field } })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const READING_TITLES: Record<Reading['field'], string> = { grade: 'How we read the grades', gender: 'How we read the genders', role: 'How we read the roles' }
const FEW = 12

function Values({ sheet, reading: { field, values }, onChange }: { sheet: ImportSheet; reading: Reading; onChange: (patch: SheetPatch) => void }) {
  const [all, setAll] = useState(false)
  const id = useId()
  const { none, options } = valueChoices(field)
  const shown = all ? values : values.slice(0, FEW)
  return (
    <section aria-labelledby={id} className="border-t border-line px-4 py-4">
      <h4 id={id} className="text-sm font-semibold text-slate-900">{READING_TITLES[field]}</h4>
      <ul className="mt-2 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {shown.map(({ from, to }) => (
          <li key={from}>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <span className="min-w-0 flex-1 break-words">We read <span className="font-medium text-slate-900">“{from}”</span> as</span>
              <select
                value={to ?? ''}
                onChange={(e) => onChange({ valueMaps: withReading(sheet.valueMaps, field, from, e.target.value || null) })}
                className={`${select} w-44 shrink-0 ${to === null && field !== 'gender' ? unsure : ''}`}
              >
                <option value="">{none}</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          </li>
        ))}
      </ul>
      {values.length > FEW && !all && (
        <button type="button" onClick={() => setAll(true)} className="mt-3 cursor-pointer rounded text-sm font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          Show all {values.length}
        </button>
      )}
    </section>
  )
}

function FirstRows({ sheet, startOpen }: { sheet: ImportSheet; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const id = useId()
  const rows = sampleOf(sheet)
  if (!rows.length) return null
  return (
    <div className="border-t border-line">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex w-full cursor-pointer items-center gap-1.5 px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-side focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        {rows.length === 1 ? 'The first row' : `The first ${rows.length} rows`}
        <ChevronDownIcon className={`h-4 w-4 text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={id} role="region" aria-label="The first rows of your file" tabIndex={0} className="overflow-x-auto pb-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
          <table className="text-sm">
            <thead>
              <tr>{sheet.columns.map((c) => <th key={c.index} scope="col" className={`whitespace-nowrap ${headCell}`}>{columnName(c)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {rows.map((row, r) => (
                <tr key={r}>{row.map((cell, c) => <td key={sheet.columns[c].index} title={cell} className="max-w-56 truncate whitespace-nowrap px-4 py-2 text-slate-700">{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// Rows the headings can be moved to. Zero: the list starts straight away.
const HEADING_ROWS = Array.from({ length: 11 }, (_, i) => i)

interface Props {
  sheet: ImportSheet
  title: string
  /** Its columns are being worked out again. */
  startingOver: boolean
  /** And that didn't save. */
  failed: boolean
  onChange: (patch: SheetPatch) => void
}

export default function SheetCard({ sheet, title, startingOver, failed, onChange }: Props) {
  const id = useId()
  const { kind } = sheet
  const says = startingOver ? null : sheetSays(sheet)
  const doubts = startingOver ? 0 : unsureColumns(sheet)
  const { headerRow } = sheet

  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-2xl border border-line">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4">
        <div className="min-w-0 flex-1 basis-60">
          <h3 id={id} className="break-words font-display text-lg font-semibold text-slate-900">{title}</h3>
          <div className="flex flex-wrap items-center gap-x-2 text-sm text-slate-600">
            <span>{rowsLabel(sheet.rowCount)}</span>
            {headerRow !== undefined && kind !== 'skip' && (
              <label className="flex items-center gap-1.5">
                <span aria-hidden="true">·</span> Headings
                <select
                  value={headerRow}
                  disabled={startingOver}
                  onChange={(e) => onChange({ headerRow: Number(e.target.value) })}
                  className="cursor-pointer rounded-md border-0 bg-fill py-1 pl-2 pr-7 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {HEADING_ROWS.map((n) => <option key={n} value={n}>{n ? `in row ${n}` : 'not in the file'}</option>)}
                  {headerRow >= HEADING_ROWS.length && <option value={headerRow}>in row {headerRow}</option>}
                </select>
              </label>
            )}
          </div>
        </div>
        <div className="max-w-full overflow-x-auto p-0.5">
          <Segmented label={`What ${title} holds`} options={KIND_CHOICES} value={kind} onChange={(next) => { if (next !== kind) onChange({ kind: next }) }} />
        </div>
      </div>

      {(says || doubts > 0) && (
        <p className="flex items-start gap-2 border-t border-line bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
          {says ?? (doubts === 1 ? 'One column is worth a look before you go on.' : `${doubts} columns are worth a look before you go on.`)}
        </p>
      )}
      {startingOver && (
        <p role="status" className="border-t border-line bg-side px-4 py-2.5 text-sm text-slate-600">
          {failed ? 'That change didn’t save, so the columns are as they were. Press Retry above.' : 'Working out the columns again…'}
        </p>
      )}

      {kind === 'skip' ? (
        <p className="border-t border-line px-4 py-3 text-sm text-slate-600">Nothing from this sheet comes in.</p>
      ) : (
        <>
          {kind !== 'unknown' && sheet.columns.length > 0 && (
            <div className="border-t border-line pb-1">
              <Columns sheet={sheet} kind={kind} disabled={startingOver} onChange={onChange} />
            </div>
          )}
          {!startingOver && readings(sheet).map((reading) => <Values key={reading.field} sheet={sheet} reading={reading} onChange={onChange} />)}
          <FirstRows key={kind === 'unknown' ? 'open' : 'closed'} sheet={sheet} startOpen={kind === 'unknown'} />
        </>
      )}
    </section>
  )
}
