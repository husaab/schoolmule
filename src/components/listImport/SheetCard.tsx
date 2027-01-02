'use client'

// One sheet of what was dropped: what it holds, where each column goes, how
// its grades were read, and its first rows. Everything can be changed.

import { useSchoolGrades } from '@/hooks/useSchoolGrades'
import { Fragment, useId, useState } from 'react'
import { ChevronDownIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import Segmented from '@/components/shared/Segmented'
import {
  DONT_BRING_IN, KIND_CHOICES, columnName, columnNote, columnTitle, fieldGroups, fieldLabel, FIELDS, headingRows, keepPlaces, lookTwice,
  namesAreWritten, readings, sampleOf, sectionKept, sendTo, sheetDoubts, sheetNotes, sheetSays, skippedLine, valueChoices, type Reading,
} from '@/lib/listImport'
import { STUDENTS_OR_NOT, columnExamples } from '@/lib/studentListImport'
import type { ImportColumn, ImportKind, ImportSheet, NameOrder, SheetPatch } from '@/services/types/listImport'
import Said from './Said'

const select =
  'cursor-pointer rounded-lg border py-2 pl-3 pr-8 text-sm transition-colors focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-60'
const LOOK = {
  plain: 'border-slate-200 bg-white text-slate-900 hover:border-slate-300',
  left: 'border-slate-200 bg-white text-slate-500 hover:border-slate-300',
  unsure: 'border-amber-400 bg-amber-50 text-slate-900',
}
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
        className={`${select} w-full ${doubtful ? LOOK.unsure : column.mappedTo === null ? LOOK.left : LOOK.plain}`}
      >
        <option value="">{DONT_BRING_IN}</option>
        {options}
        {!known && <option value={column.mappedTo ?? ''}>{fieldLabel(kind, column.mappedTo ?? '')}</option>}
      </select>
      {doubtful && <p className="mt-1 text-xs font-medium text-amber-800">We’re not sure about this one</p>}
    </>
  )
}

function Columns({ sheet, kind, disabled, examples, onChange }: { sheet: ImportSheet; kind: ImportKind; disabled: boolean; examples: boolean; onChange: (column: ImportColumn, field: string | null) => void }) {
  /** What is in a column: its first values where they are wanted, else how it is filled. */
  const holds = (column: ImportColumn) => {
    const values = examples ? columnExamples(sheet, column) : []
    return values.length ? values.map((value, i) => <Fragment key={value}>{i > 0 && ', '}<bdi>{value}</bdi></Fragment>) : columnNote(column)
  }
  return (
    <div>
      <table className="w-full table-fixed text-sm">
        <thead className="border-b border-line">
          <tr>
            <th scope="col" className={`w-[45%] sm:w-[34%] ${headCell}`}>Column in your file</th>
            <th scope="col" className={`w-[30%] max-sm:hidden ${headCell}`}>What’s in it</th>
            <th scope="col" className={headCell}>Goes to</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sheet.columns.map((column) => (
            <tr key={column.index}>
              <th scope="row" className="break-words px-4 py-2.5 text-left font-medium text-slate-900">
                <span title={columnTitle(column)}>{columnName(column)}</span>
                {/* A phone has no room for its own column. */}
                <span className="line-clamp-2 font-normal text-slate-600 sm:hidden">{holds(column)}</span>
              </th>
              <td className="px-4 py-2.5 text-slate-600 max-sm:hidden"><span className="line-clamp-2 break-words">{holds(column)}</span></td>
              <td className="px-4 py-2">
                <GoesTo
                  kind={kind}
                  column={column}
                  disabled={disabled}
                  onChange={(field) => onChange(column, field)}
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

function Values({ sheet, reading: { field, values: now }, disabled, onChange }: { sheet: ImportSheet; reading: Reading; disabled: boolean; onChange: (patch: SheetPatch) => void }) {
  const [all, setAll] = useState(false)
  // What we couldn't read comes first, and one that was just set stays where it was.
  const [drawn, setDrawn] = useState(now)
  const values = keepPlaces(drawn, now)
  if (values === now && drawn !== now) setDrawn(now)
  const id = useId()
  const { codes } = useSchoolGrades()
  // A grade we read that the school doesn't have stays on show, so Check can say so.
  const { none, options } = valueChoices(field, [...codes, ...values.map((v) => v.to ?? '')])
  const shown = all ? values : values.slice(0, FEW)
  return (
    <section aria-labelledby={id} className="border-t border-line px-4 py-4">
      <h4 id={id} className="text-sm font-semibold text-slate-900">{READING_TITLES[field]}</h4>
      <ul className="mt-2 grid grid-cols-1 gap-x-10 gap-y-2 md:grid-cols-2">
        {shown.map(({ from, to }) => {
          // "4A" is Grade 4 and section A, and keeps its section whatever grade is chosen.
          const section = sectionKept(sheet, field, from)
          return (
            <li key={from}>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <span className="min-w-0 flex-1 break-words">We read <span className="font-medium text-slate-900">“<bdi>{from}</bdi>”</span> as</span>
                <select
                  value={to ?? ''}
                  disabled={disabled}
                  onChange={(e) => onChange({ valueMaps: { [field]: { [from]: e.target.value || null } } })}
                  className={`${select} w-48 shrink-0 ${to === null && field !== 'gender' ? LOOK.unsure : LOOK.plain}`}
                >
                  <option value="">{none}</option>
                  {options.map((o) => <option key={o.value} value={o.value}>{section ? `${o.label}, section ${section}` : o.label}</option>)}
                </select>
              </label>
            </li>
          )
        })}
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
              <tr>{sheet.columns.map((c) => <th key={c.index} scope="col" title={columnTitle(c) ?? columnName(c)} className={`max-w-56 truncate ${headCell}`}>{columnName(c)}</th>)}</tr>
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

const smallSelect =
  'cursor-pointer rounded-md border-0 bg-fill py-1 pl-2 pr-7 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-accent disabled:cursor-not-allowed disabled:opacity-60'

interface Props {
  sheet: ImportSheet
  title: string
  /** The row its headings were in when the page opened. */
  headingsFoundIn?: number
  /** Its columns are being worked out again. */
  startingOver: boolean
  /** And that didn't save. */
  failed: boolean
  /** The lists are being checked as they are. */
  locked: boolean
  /** "14 rows had text only in columns that aren't brought in." */
  unread?: string
  /** Only students come in (Students → Import students): its columns show what is in them, and it is asked only whether the sheet comes in, where the file has several. */
  studentsOnly?: 'one sheet' | 'several sheets'
  onChange: (patch: SheetPatch) => void
}

export default function SheetCard({ sheet, title, headingsFoundIn, startingOver, failed, locked, unread, studentsOnly, onChange }: Props) {
  const id = useId()
  const { kind } = sheet
  const says = startingOver ? null : sheetSays(sheet) ?? sheetDoubts(sheet)
  const { headerRow } = sheet
  const skipped = startingOver ? null : skippedLine(sheet.skippedAbove)
  const nameOrder = startingOver ? null : namesAreWritten(sheet)
  // "Grade now comes from …", until the next change.
  const [moved, setMoved] = useState<string | null>(null)

  const change = (patch: SheetPatch) => {
    setMoved(null)
    onChange(patch)
  }
  const send = (column: ImportColumn, field: string | null) => {
    const { mapping, letGo } = sendTo(sheet.columns, column.index, field)
    change({ mapping })
    if (letGo && field && kind !== 'unknown' && kind !== 'skip') {
      setMoved(`${fieldLabel(kind, field)} now comes from “${columnName(column)}”, so “${columnName(letGo)}” isn’t brought in.`)
    }
  }

  return (
    <section aria-labelledby={id} className="overflow-hidden rounded-2xl border border-line">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4">
        <div className="min-w-0 flex-1 basis-60">
          <h3 id={id} className="break-words font-display text-lg font-semibold text-slate-900">{title}</h3>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span>{rowsLabel(sheet.rowCount)}</span>
            {headerRow !== undefined && kind !== 'skip' && (
              <label className="flex items-center gap-1.5">
                Headings
                <select
                  value={headerRow}
                  disabled={startingOver || locked}
                  onChange={(e) => change({ headerRow: Number(e.target.value) })}
                  className={smallSelect}
                >
                  {headingRows(headerRow, headingsFoundIn).map((n) => <option key={n} value={n}>{n ? `in row ${n}` : 'not in the file'}</option>)}
                </select>
              </label>
            )}
            {kind !== 'skip' && nameOrder && (
              <label className="flex items-center gap-1.5">
                Names without a comma are written
                <select value={nameOrder} disabled={locked} onChange={(e) => change({ nameOrder: e.target.value as NameOrder })} className={smallSelect}>
                  <option value="first_last">First Last</option>
                  <option value="last_first">Last First</option>
                </select>
              </label>
            )}
          </div>
          {kind !== 'skip' && skipped && <p className="mt-1 text-sm text-slate-600">{skipped}</p>}
        </div>
        {studentsOnly !== 'one sheet' && (
          <div className="max-w-full overflow-x-auto p-0.5">
            <Segmented label={`What ${title} holds`} options={studentsOnly ? STUDENTS_OR_NOT : KIND_CHOICES} value={kind} disabled={locked} onChange={(next) => { if (next !== kind) change({ kind: next }) }} />
          </div>
        )}
      </div>

      {says && (
        <p className="flex items-start gap-2 border-t border-line bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
          {says}
        </p>
      )}
      {sheetNotes(sheet, unread).map(({ text, warn }) => (
        <p key={text} className={`flex items-start gap-2 border-t border-line px-4 py-2.5 text-sm ${warn ? 'bg-amber-50 text-amber-900' : 'bg-side text-slate-700'}`}>
          {warn && <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />}
          {text}
        </p>
      ))}
      {moved && <p role="status" className="break-words border-t border-line bg-side px-4 py-2.5 text-sm text-slate-700"><Said>{moved}</Said></p>}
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
              <Columns sheet={sheet} kind={kind} disabled={startingOver || locked} examples={Boolean(studentsOnly)} onChange={send} />
            </div>
          )}
          {!startingOver && readings(sheet).map((reading) => <Values key={reading.field} sheet={sheet} reading={reading} disabled={locked} onChange={change} />)}
          <FirstRows key={kind === 'unknown' ? 'open' : 'closed'} sheet={sheet} startOpen={kind === 'unknown'} />
        </>
      )}
    </section>
  )
}
