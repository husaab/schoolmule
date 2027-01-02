// Pieces of a high school record that the office and a family both see.

import { CheckCircleIcon } from '@heroicons/react/24/outline'
import { dayWords } from '@/lib/courseMarks'
import type { AttemptTone } from '@/lib/highSchoolRecord'
import type { DiplomaProgress } from '@/services/types/highSchool'

export const ATTEMPT_TONE: Record<AttemptTone, string> = { good: 'bg-emerald-50 text-emerald-800', bad: 'bg-rose-50 text-rose-700', wait: 'bg-amber-50 text-amber-800', quiet: 'bg-slate-100 text-slate-700' }

export const Meter = ({ done, needed, label, bar = 'bg-accent' }: { done: number; needed: number; label: string; bar?: string }) => (
  <div>
    <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-slate-700">{label}</span><span className="font-semibold tabular-nums text-slate-900">{done} of {needed}</span></div>
    <div className="mt-1.5 h-2 rounded-full bg-slate-100" role="progressbar" aria-label={label} aria-valuenow={done} aria-valuemin={0} aria-valuemax={needed}>
      <div className={`h-2 rounded-full ${bar}`} style={{ width: `${needed > 0 ? Math.min(100, (done / needed) * 100) : 100}%` }} />
    </div>
  </div>
)

const Tick = ({ met }: { met: boolean }) => <CheckCircleIcon className={`mt-0.5 h-4 w-4 shrink-0 ${met ? 'text-emerald-600' : 'text-slate-300'}`} aria-hidden />

/** The compulsory credits, each with the course that fills it. `codeOf`: a course's code by its attempt. */
export const CompulsoryList = ({ slots, codeOf, pad = 'px-6' }: { slots: DiplomaProgress['compulsory']['slots']; codeOf: (attemptId: string) => string | null | undefined; pad?: string }) => (
  <ul className="pb-2">
    {slots.map((s) => {
      const met = s.earned >= s.needed
      return (
        <li key={s.id} className={`flex items-start gap-2.5 border-t border-line py-2 text-sm ${pad}`}>
          <Tick met={met} />
          <span className={`min-w-0 flex-1 ${met ? 'text-slate-900' : 'text-slate-600'}`}>{s.label}<span className="sr-only">{met ? ', met' : ', not met yet'}</span></span>
          <span className="shrink-0 text-right text-slate-500">{s.courses.map(codeOf).filter(Boolean).join(', ') || (met ? '' : s.needed === 1 ? 'To do' : `${s.earned} of ${s.needed}`)}</span>
        </li>
      )
    })}
  </ul>
)

/** Literacy, online learning and the like; community hours have their own list. */
export const OtherRequirements = ({ other, pad = 'px-6', action }: { other: DiplomaProgress['other']; pad?: string; action?: (r: DiplomaProgress['other'][number]) => React.ReactNode }) => (
  <ul className="pb-2">
    {other.filter((r) => r.id !== 'hours').map((r) => (
      <li key={r.id} className={`flex items-center gap-2.5 border-t border-line py-2 text-sm ${pad}`}>
        <Tick met={r.met} />
        <span className="min-w-0 flex-1">
          <span className="block text-slate-900">{r.label}</span>
          <span className="block text-slate-500">{[r.how ?? (r.needed ? `${r.done} of ${r.needed}` : r.met ? 'Met by a course' : 'Not met yet'), r.metOn && dayWords(r.metOn)].filter(Boolean).join(', ')}</span>
        </span>
        {action?.(r)}
      </li>
    ))}
  </ul>
)
