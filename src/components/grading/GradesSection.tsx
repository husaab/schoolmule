'use client'
// Grades 1 to 8: what the report card shows, what families see online, and
// which letters, with the same mark worked out beside every grade.

import type { ReactNode } from 'react'
import Segmented from '@/components/shared/Segmented'
import { GRADED, type MarkShow, type OnlineShow, type SchoolGrading } from '@/reportkit/grading'
import { GRADES_LEAD, ONLINE_OPTIONS, SHOW_OPTIONS, editGrades, exampleOf, problemsAt, sharedRule } from '@/lib/gradingPage'
import type { GradingProblem } from '@/reportkit/grading'
import { GradingSection, Problems, gradingSelect } from './parts'

interface Props {
  draft: SchoolGrading
  problems: GradingProblem[]
  onChange: (next: SchoolGrading) => void
  aside?: ReactNode
}

const ALL = [...GRADED]

function Row({ name, grades, draft, onChange, all = false }: { name: string; grades: string[]; draft: SchoolGrading; onChange: Props['onChange']; all?: boolean }) {
  const report = sharedRule(draft, grades, 'report')
  const online = sharedRule(draft, grades, 'online')
  const scaleId = sharedRule(draft, grades, 'scaleId')
  const example = all ? null : exampleOf(grades[0], draft)
  const many = draft.scales.length > 1
  const edit = (patch: Parameters<typeof editGrades>[2]) => onChange(editGrades(draft, grades, patch))
  return (
    <div
      role="group"
      aria-label={name}
      data-testid={all ? 'grades-all' : `grade-${grades[0]}`}
      className={`grid grid-cols-1 items-center gap-x-4 gap-y-2 border-b border-line py-3 md:py-2 ${many ? 'md:grid-cols-[6rem_17rem_minmax(0,1fr)_minmax(0,9rem)_9.5rem]' : 'md:grid-cols-[6rem_17rem_minmax(0,1fr)_9.5rem]'} ${all ? 'bg-fill/50 md:-mx-3 md:rounded-lg md:border-b-0 md:px-3' : ''}`}
    >
      <p className={`text-sm ${all ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}`}>{name}</p>
      <div>
        <p className="mb-1 text-xs text-slate-500 md:hidden">Report card</p>
        <Segmented<MarkShow | ''> label={`${name}: report card`} options={SHOW_OPTIONS} value={report ?? ''} onChange={(v) => v && edit({ report: v })} className="w-full" />
      </div>
      <label className="block">
        <span className="mb-1 block text-xs text-slate-500 md:sr-only">Online and emails</span>
        <select value={online ?? ''} onChange={(e) => edit({ online: e.target.value as OnlineShow })} className={gradingSelect}>
          {online === null && <option value="" disabled>Different by grade</option>}
          {ONLINE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      </label>
      {many && (
        <label className="block">
          <span className="mb-1 block text-xs text-slate-500 md:sr-only">Letters</span>
          <select value={scaleId ?? ''} onChange={(e) => edit({ scaleId: e.target.value })} className={gradingSelect}>
            {scaleId === null && <option value="" disabled>Different by grade</option>}
            {draft.scales.map((s) => <option key={s.id} value={s.id}>{s.name || 'No name yet'}</option>)}
          </select>
        </label>
      )}
      {example ? (
        <p className="text-sm tabular-nums text-slate-600" data-testid="example">
          <span className="font-medium text-slate-900">{example.report}</span>
          {example.online !== example.report && <span className="text-slate-500"> · online {example.online}</span>}
        </p>
      ) : <span className="hidden md:block" />}
    </div>
  )
}

export default function GradesSection({ draft, problems, onChange, aside }: Props) {
  const many = draft.scales.length > 1
  return (
    <GradingSection id="grades" title="Grades 1 to 8" lead={GRADES_LEAD} aside={aside}>
      <div className={`hidden gap-x-4 pb-1.5 text-xs font-medium text-slate-500 md:grid ${many ? 'md:grid-cols-[6rem_17rem_minmax(0,1fr)_minmax(0,9rem)_9.5rem]' : 'md:grid-cols-[6rem_17rem_minmax(0,1fr)_9.5rem]'}`} aria-hidden="true">
        <span />
        <span>Report card</span>
        <span>Online and emails</span>
        {many && <span>Letters</span>}
        <span>82.4% shows as</span>
      </div>
      <Row name="All grades" grades={ALL} draft={draft} onChange={onChange} all />
      {GRADED.map((g) => <Row key={g} name={`Grade ${g}`} grades={[g]} draft={draft} onChange={onChange} />)}
      <Problems messages={GRADED.flatMap((g) => problemsAt(problems, `grade:${g}`))} />
    </GradingSection>
  )
}
