'use client'
// The school's letters and the percentage each one starts at. A letter runs up
// to the next one, so there is never a mark without a letter in between.

import { useEffect, useRef, useState } from 'react'
import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import { LIMITS, SCALE_PRESETS, bandRanges, type GradingProblem, type LetterScale, type SchoolGrading } from '@/reportkit/grading'
import { addBand, addScale, editBand, percentShown, percentTyped, presetOf, problemsAt, removeBand, removeScale, renameScale, stripOf, tryMark, usesOfScale, withPreset } from '@/lib/gradingPage'
import { GradingSection, Problems, gradingInput, gradingSelect, quietButton, smallIconButton } from './parts'

interface Props {
  draft: SchoolGrading
  problems: GradingProblem[]
  onChange: (next: SchoolGrading) => void
}

const COLUMNS = 'grid grid-cols-[5rem_6rem_minmax(0,1fr)_2.25rem] items-center gap-2 sm:grid-cols-[6rem_7rem_5.5rem_minmax(0,1fr)_2.25rem]'

function Strip({ scale, below }: { scale: LetterScale; below: SchoolGrading['below'] }) {
  const parts = stripOf(scale, below)
  return (
    <div className="mt-4" aria-hidden="true">
      <div className="flex h-8 overflow-hidden rounded-lg">
        {parts.map((p, i) => (
          <span
            key={p.key}
            style={{ flexGrow: p.share, flexBasis: 0, ...(p.low ? {} : { backgroundColor: `color-mix(in oklab, var(--color-accent) ${Math.round(14 + (66 * i) / Math.max(1, parts.length - 1))}%, white)` }) }}
            className={`flex min-w-0 items-center justify-center overflow-hidden border-r border-white text-xs font-medium last:border-r-0 ${p.low ? 'bg-slate-200 text-slate-600' : i > parts.length * 0.6 ? 'text-white' : 'text-slate-800'}`}
          >
            {/* A phone is too narrow for a letter that covers only a few percent. */}
            {p.share >= 3 && <span className={p.share < 9 ? 'hidden sm:inline' : ''}>{p.label}</span>}
          </span>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs tabular-nums text-slate-500"><span>0%</span><span>100%</span></div>
    </div>
  )
}

function ScaleCard({ scale, draft, problems, onChange }: { scale: LetterScale } & Props) {
  const [tried, setTried] = useState('89.6')
  // A row just added isn't told off before it is filled in.
  const [adding, setAdding] = useState(false)
  const lastRow = useRef<HTMLInputElement>(null)
  const focusLast = useRef(false)
  useEffect(() => {
    if (!focusLast.current) return
    focusLast.current = false
    lastRow.current?.focus()
  }, [scale.bands.length])

  const many = draft.scales.length > 1
  const ready = { ...scale, bands: scale.bands.filter((b) => Number.isInteger(b.min)) }
  const ranges = new Map(bandRanges(ready, draft.below).map((r) => [r.id, r]))
  const preset = presetOf(scale, draft.below)
  const uses = usesOfScale(draft, scale.id)
  const result = tryMark(tried, scale, draft)
  const messages = adding ? [] : problemsAt(problems, `scale:${scale.id}`)

  return (
    <div
      className="rounded-2xl border border-line p-4 sm:p-5"
      data-testid={`scale-${scale.id}`}
      onBlur={(e) => e.target instanceof HTMLInputElement && setAdding(false)}
    >
      <div className="flex flex-wrap items-end gap-3">
        {many && (
          <label className="min-w-40 flex-1 sm:max-w-56">
            <span className="mb-1 block text-xs font-medium text-slate-500">Name</span>
            <input value={scale.name} maxLength={LIMITS.name} onChange={(e) => onChange(renameScale(draft, scale.id, e.target.value))} className={gradingInput} />
          </label>
        )}
        <label className="min-w-44 flex-1 sm:max-w-60">
          <span className="mb-1 block text-xs font-medium text-slate-500">Start from</span>
          <select
            value={preset?.key ?? ''}
            onChange={(e) => {
              const picked = SCALE_PRESETS.find((p) => p.key === e.target.value)
              if (picked) onChange(withPreset(draft, scale.id, picked))
            }}
            className={gradingSelect}
          >
            {!preset && <option value="">Your own letters</option>}
            {SCALE_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </label>
        {many && (
          <button type="button" onClick={() => onChange(removeScale(draft, scale.id))} className={`${quietButton} ml-auto !text-rose-600 hover:!bg-rose-50`}>
            <TrashIcon className="h-4 w-4" /> Remove these letters
          </button>
        )}
      </div>
      <p className="mt-2 text-sm text-slate-500">{preset ? preset.note : 'Changed from the ready-made sets.'} {uses ? `Used by ${uses}.` : 'Nothing shows these letters yet.'}</p>

      <div className={`${COLUMNS} mt-4 pb-1 text-xs font-medium text-slate-500`} aria-hidden="true">
        <span>Letter</span>
        <span>Starts at</span>
        <span>Covers</span>
        <span className="hidden sm:block">What it means (optional)</span>
        <span />
      </div>
      <ul className="space-y-2">
        {scale.bands.map((b, i) => {
          const r = ranges.get(b.id)
          const name = b.label || `Row ${i + 1}`
          return (
            <li key={b.id} className={COLUMNS} data-testid="letter-row">
              <input
                ref={i === scale.bands.length - 1 ? lastRow : undefined}
                value={b.label}
                maxLength={LIMITS.letter}
                aria-label={`Letter ${i + 1}`}
                onChange={(e) => onChange(editBand(draft, scale.id, b.id, { label: e.target.value }))}
                className={`${gradingInput} font-semibold`}
              />
              <span className="relative block">
                <input
                  value={percentShown(b.min)}
                  inputMode="numeric"
                  aria-label={`${name} starts at, percent`}
                  onChange={(e) => onChange(editBand(draft, scale.id, b.id, { min: percentTyped(e.target.value) }))}
                  className={`${gradingInput} pr-7 tabular-nums`}
                />
                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-sm text-slate-400">%</span>
              </span>
              <span className="text-sm tabular-nums text-slate-600">{r ? (r.from === r.to ? `${r.from}%` : `${r.from} to ${r.to}%`) : '—'}</span>
              <input
                value={b.description ?? ''}
                maxLength={LIMITS.description}
                aria-label={`What ${name} means`}
                placeholder="What it means (optional)"
                onChange={(e) => onChange(editBand(draft, scale.id, b.id, { description: e.target.value || undefined }))}
                className={`${gradingInput} order-last col-span-4 sm:order-none sm:col-span-1 sm:placeholder:text-transparent`}
              />
              <button type="button" aria-label={`Remove ${name}`} disabled={scale.bands.length === 1} onClick={() => onChange(removeBand(draft, scale.id, b.id))} className={smallIconButton}>
                <TrashIcon className="h-4 w-4" />
              </button>
            </li>
          )
        })}
      </ul>
      <button
        type="button"
        disabled={scale.bands.length >= LIMITS.bands}
        onClick={() => {
          focusLast.current = true
          setAdding(true)
          onChange(addBand(draft, scale.id))
        }}
        className={`${quietButton} -ml-2.5 mt-2`}
      >
        <PlusIcon className="h-4 w-4" /> Add a letter
      </button>
      <Problems messages={messages} />
      <Strip scale={ready} below={draft.below} />
      <label className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
        Try a mark
        <input value={tried} inputMode="decimal" onChange={(e) => setTried(e.target.value)} className={`${gradingInput} !w-20 tabular-nums`} />
        <span aria-live="polite">{result ? <>is <strong className="font-semibold text-slate-900">{result}</strong></> : 'Type a number from 0 to 100.'}</span>
      </label>
    </div>
  )
}

export default function LettersSection({ draft, problems, onChange }: Props) {
  return (
    <GradingSection id="letters" title="Letters" lead="Say where each letter starts. It covers everything up to the next one. A mark is rounded to a whole percent first, so 89.6 counts as 90.">
      <div className="space-y-4">
        {draft.scales.map((s) => <ScaleCard key={s.id} scale={s} draft={draft} problems={problems} onChange={onChange} />)}
      </div>
      <Problems messages={problemsAt(problems, 'scales')} />
      {draft.scales.length < LIMITS.scales && (
        <button type="button" onClick={() => onChange(addScale(draft).grading)} className={`${quietButton} -ml-2.5 mt-2`}>
          <PlusIcon className="h-4 w-4" /> Use different letters for some grades
        </button>
      )}
    </GradingSection>
  )
}
