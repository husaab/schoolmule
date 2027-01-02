'use client'
// JK and SK: what a teacher gives each skill on the progress report and on the
// report card, and the skills themselves.

import { useEffect, useRef, useState } from 'react'
import { ArrowDownIcon, ArrowUpIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import Segmented from '@/components/shared/Segmented'
import { Button } from '@/components/shared/modalKit'
import { KINDERGARTEN, LIMITS, ratingOf, ratingOptions, type GradingProblem, type KindergartenGrade, type RatingKind, type RatingTone, type SchoolGrading, type SkillLevel } from '@/reportkit/grading'
import type { DocType } from '@/reportkit/types'
import {
  DOC_TYPES, DOC_WORDS, KIND_OPTIONS, TONE_HINT, TONE_OPTIONS, addLevel, copyRating, editLevel, editRating, moveLevel, problemsAt, ratingsKey, removeLevel, skillCount, skillsLine,
} from '@/lib/gradingPage'
import type { GradingPageData } from '@/services/types/schoolGrading'
import { GradingSection, Problems, gradingInput, gradingSelect, quietButton, smallIconButton } from './parts'

interface Props {
  draft: SchoolGrading
  problems: GradingProblem[]
  page: GradingPageData
  onChange: (next: SchoolGrading) => void
  onEditSkills: (grade: KindergartenGrade) => void
  onStarter: (grade: KindergartenGrade, docType: DocType) => Promise<void>
}

const GRADES = KINDERGARTEN.map((g) => ({ id: g, label: g }))
const DOCS = DOC_TYPES.map((d) => ({ id: d, label: DOC_WORDS[d] }))

function Levels({ levels, used, problems, onChange }: { levels: SkillLevel[]; used: Record<string, number>; problems: string[]; onChange: (levels: SkillLevel[]) => void }) {
  const [adding, setAdding] = useState(false)
  const lastRow = useRef<HTMLInputElement>(null)
  const focusLast = useRef(false)
  useEffect(() => {
    if (!focusLast.current) return
    focusLast.current = false
    lastRow.current?.focus()
  }, [levels.length])
  const columns = 'grid grid-cols-[6rem_minmax(0,1fr)_auto] items-center gap-2 md:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1.4fr)_9rem_auto]'
  return (
    <div onBlur={(e) => e.target instanceof HTMLInputElement && setAdding(false)}>
      <div className="hidden gap-2 pb-1 text-xs font-medium text-slate-500 md:grid md:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1.4fr)_9rem_6.75rem]" aria-hidden="true">
        <span>Code</span>
        <span>Words</span>
        <span>More about it (optional)</span>
        <span>It means</span>
        <span />
      </div>
      <ul className="space-y-4 md:space-y-2">
        {levels.map((l, i) => {
          const name = l.code || `Rating ${i + 1}`
          const edit = (patch: Partial<Omit<SkillLevel, 'id'>>) => onChange(editLevel(levels, l.id, patch))
          return (
            <li key={l.id} className={columns} data-testid="level-row">
              <input ref={i === levels.length - 1 ? lastRow : undefined} value={l.code} maxLength={LIMITS.code} aria-label={`Code of rating ${i + 1}`} placeholder="Code" onChange={(e) => edit({ code: e.target.value })} className={`${gradingInput} font-semibold`} />
              <input value={l.label} maxLength={LIMITS.label} aria-label={`Words for ${name}`} placeholder="Words" onChange={(e) => edit({ label: e.target.value })} className={`${gradingInput} order-1 col-span-3 md:order-none md:col-span-1`} />
              <input value={l.description ?? ''} maxLength={LIMITS.description} aria-label={`More about ${name}`} placeholder="More about it (optional)" onChange={(e) => edit({ description: e.target.value || undefined })} className={`${gradingInput} order-2 col-span-3 md:order-none md:col-span-1 md:placeholder:text-transparent`} />
              <select value={l.tone} aria-label={`What ${name} means for the child`} onChange={(e) => edit({ tone: e.target.value as RatingTone })} className={`${gradingSelect} order-3 col-span-3 md:order-none md:col-span-1`}>
                {TONE_OPTIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              <span className="col-span-2 flex justify-end md:col-span-1">
                <button type="button" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => onChange(moveLevel(levels, l.id, -1))} className={smallIconButton}><ArrowUpIcon className="h-4 w-4" /></button>
                <button type="button" aria-label={`Move ${name} down`} disabled={i === levels.length - 1} onClick={() => onChange(moveLevel(levels, l.id, 1))} className={smallIconButton}><ArrowDownIcon className="h-4 w-4" /></button>
                <button type="button" aria-label={`Remove ${name}`} disabled={levels.length === 1} onClick={() => onChange(removeLevel(levels, l.id))} className={smallIconButton}><TrashIcon className="h-4 w-4" /></button>
              </span>
            </li>
          )
        })}
      </ul>
      <button
        type="button"
        disabled={levels.length >= LIMITS.levels}
        onClick={() => {
          focusLast.current = true
          setAdding(true)
          onChange(addLevel(levels))
        }}
        className={`${quietButton} -ml-2.5 mt-2`}
      >
        <PlusIcon className="h-4 w-4" /> Add a rating
      </button>
      <Problems messages={adding ? [] : problems} />
      <p className="mt-2 max-w-[68ch] text-sm text-slate-500">
        {TONE_HINT}
        {Object.keys(used).length > 0 && ' Change a code and the ratings already given change with it.'}
      </p>
    </div>
  )
}

export default function KindergartenSection({ draft, problems, page, onChange, onEditSkills, onStarter }: Props) {
  const facts = page.kindergarten
  const [grade, setGrade] = useState<KindergartenGrade>(facts.jkStudents === 0 && facts.skStudents > 0 ? 'SK' : 'JK')
  const [docType, setDocType] = useState<DocType>('progress_report')
  const [starting, setStarting] = useState(false)
  const rating = ratingOf(draft, grade, docType)
  const key = ratingsKey(grade, docType)
  const used = page.ratingsInUse[key] ?? {}
  const given = Object.values(used).reduce((n, x) => n + x, 0)
  const skills = skillCount(facts, grade, docType)
  const what = `${grade} ${DOC_WORDS[docType].toLowerCase()}`
  const problem = problemsAt(problems, `kindergarten:${key}`)
  const elsewhere = problems.filter((p) => p.at.startsWith('kindergarten:') && p.at !== `kindergarten:${key}`).map((p) => p.message)
  const edit = (patch: Parameters<typeof editRating>[3]) => onChange(editRating(draft, grade, docType, patch))

  return (
    <GradingSection id="kindergarten" title="JK and SK" lead="JK and SK are rated skill by skill. Each report has its own ratings.">
      <div className="flex flex-wrap gap-2">
        <Segmented label="Grade" options={GRADES} value={grade} onChange={setGrade} />
        <Segmented label="Report" options={DOCS} value={docType} onChange={setDocType} />
      </div>

      <div className="mt-4 rounded-2xl border border-line p-4 sm:p-5" data-testid="rating-card">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 max-w-full">
            <p className="mb-1 text-xs font-medium text-slate-500">Teachers rate each skill with</p>
            <Segmented<RatingKind> label={`How the ${what} is rated`} options={KIND_OPTIONS} value={rating.kind} onChange={(kind) => edit({ kind })} className="max-w-full" />
          </div>
          <label className="min-w-48">
            <span className="mb-1 block text-xs font-medium text-slate-500">Copy from</span>
            <select
              value=""
              onChange={(e) => {
                const [g, d] = e.target.value.split(':') as [KindergartenGrade, DocType]
                if (d) onChange(copyRating(draft, { grade: g, docType: d }, { grade, docType }))
              }}
              className={gradingSelect}
            >
              <option value="">Choose a report</option>
              {KINDERGARTEN.flatMap((g) => DOC_TYPES.map((d) => (g === grade && d === docType ? null : <option key={`${g}:${d}`} value={`${g}:${d}`}>{g} {DOC_WORDS[d].toLowerCase()}</option>)))}
            </select>
          </label>
        </div>
        {given > 0 && <p className="mt-3 text-sm text-slate-600">Teachers have given {given.toLocaleString('en-CA')} of these ratings this year. If one of them stops existing, you’re asked what it becomes before anything is saved.</p>}

        <div className="mt-4">
          {rating.kind === 'levels' && <Levels key={key} levels={rating.levels} used={used} problems={problem} onChange={(levels) => edit({ levels })} />}
          {rating.kind === 'letters' && (
            <>
              {draft.scales.length > 1 && (
                <label className="mb-3 block max-w-60">
                  <span className="mb-1 block text-xs font-medium text-slate-500">Which letters</span>
                  <select value={rating.scaleId} onChange={(e) => edit({ scaleId: e.target.value })} className={gradingSelect}>
                    {draft.scales.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </label>
              )}
              <p className="text-sm text-slate-600">Teachers pick one of your letters for each skill:</p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {ratingOptions(draft, grade, docType).map((o) => (
                  <li key={o.value} className="rounded-lg bg-fill px-2.5 py-1 text-sm"><strong className="font-semibold text-slate-900">{o.value}</strong> <span className="text-slate-500">{o.label}</span></li>
                ))}
              </ul>
              <Problems messages={problem} />
            </>
          )}
          {rating.kind === 'percent' && <p className="text-sm text-slate-600">Teachers type a whole number from 0 to 100 for each skill. It prints as a percentage.</p>}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-4">
          <p className="text-sm text-slate-700">
            <span className="font-medium text-slate-900">{skillsLine(skills)}</span> on the {what}.
            {skills === 0 && ' Start with our list, then change it as you like.'}
          </p>
          <span className="flex flex-wrap gap-2">
            {skills === 0 && (
              <Button
                type="button"
                loading={starting}
                onClick={() => {
                  setStarting(true)
                  void onStarter(grade, docType).finally(() => setStarting(false))
                }}
              >
                Use the starter list
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={() => onEditSkills(grade)}><PencilSquareIcon className="h-4 w-4" /> {skills === 0 ? 'Write our own' : 'Edit skills'}</Button>
          </span>
        </div>
      </div>
      <Problems messages={elsewhere} />
    </GradingSection>
  )
}
