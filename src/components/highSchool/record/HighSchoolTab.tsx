'use client'
// The student profile's High school tab, for whoever holds the record: credits
// and what is left for the diploma, every course by year, community hours and
// the other requirements. Each part is edited where it is shown.

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AcademicCapIcon, CheckCircleIcon, PencilSquareIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline'
import Spinner from '@/components/Spinner'
import { ConfirmDialog, type ConfirmRequest } from '@/components/report-designer/ConfirmDialog'
import MenuButton, { type MenuItem } from '@/components/shared/MenuButton'
import { Card, EmptyState } from '@/components/student/profile/ui'
import { dayWords } from '@/lib/courseMarks'
import { takesNotes } from '@/lib/transcript'
import { attemptStatus, byYear, canWithdraw, earnedWords, leftToDo, progressLine, requirementOf, type AttemptTone } from '@/lib/highSchoolRecord'
import { isApiError } from '@/services/apiClient'
import { deleteCommunityHours, deletePriorCredit, getHighSchoolRecord } from '@/services/highSchoolService'
import type { CommunityHours, CourseAttempt, HighSchoolRecord, RequirementId } from '@/services/types/highSchool'
import { useNotificationStore } from '@/store/useNotificationStore'
import { wordsOf } from '../words'
import { CorrectionsDialog, CountsAsDialog, DetailsDialog, HoursDialog, LeavingDialog, NotesDialog, PriorCreditDialog, RequirementDialog } from './dialogs'
import TranscriptCard from './TranscriptCard'

const TONE: Record<AttemptTone, string> = { good: 'bg-emerald-50 text-emerald-800', bad: 'bg-rose-50 text-rose-700', wait: 'bg-amber-50 text-amber-800', quiet: 'bg-slate-100 text-slate-700' }
const iconButton =
  'inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-fill hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const textButton = 'inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-accent hover:text-accent-strong'

type Open =
  | { kind: 'details' }
  | { kind: 'prior'; attempt: CourseAttempt | null }
  | { kind: 'hours'; entry: CommunityHours | null }
  | { kind: 'requirement'; id: RequirementId; label: string }
  | { kind: 'leaving' | 'counts' | 'notes' | 'corrections'; attempt: CourseAttempt }

const Meter = ({ done, needed, label }: { done: number; needed: number; label: string }) => (
  <div>
    <div className="flex items-baseline justify-between gap-3 text-sm"><span className="text-slate-700">{label}</span><span className="font-semibold tabular-nums text-slate-900">{done} of {needed}</span></div>
    <div className="mt-1.5 h-2 rounded-full bg-slate-100" role="progressbar" aria-label={label} aria-valuenow={done} aria-valuemin={0} aria-valuemax={needed}>
      <div className="h-2 rounded-full bg-accent" style={{ width: `${needed > 0 ? Math.min(100, (done / needed) * 100) : 100}%` }} />
    </div>
  </div>
)

interface HighSchoolTabProps {
  studentId: string
  /** Opens the student's own details (education number, birth date); left out for whoever can't change them. */
  onEditStudent?: () => void
}

export default function HighSchoolTab({ studentId, onEditStudent }: HighSchoolTabProps) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [state, setState] = useState<{ studentId: string; data: HighSchoolRecord | null; none: boolean } | null>(null)
  const [open, setOpen] = useState<Open | null>(null)
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null)

  const load = useCallback(() => getHighSchoolRecord(studentId).then(
    (data) => setState({ studentId, data, none: false }),
    (err: unknown) => setState({ studentId, data: null, none: isApiError(err) && err.status === 404 }),
  ), [studentId])
  useEffect(() => { void load() }, [load])

  if (state?.studentId !== studentId) return <div className="flex justify-center py-16"><Spinner size="lg" /></div>
  const { data } = state
  if (!data) {
    return (
      <Card>
        <EmptyState icon={AcademicCapIcon} title={state.none ? 'No high school record' : 'The record couldn’t be loaded'}>
          {state.none ? 'A record starts when a student reaches Grade 9.' : <button type="button" onClick={() => void load()} className={textButton}>Try again</button>}
        </EmptyState>
      </Card>
    )
  }

  const { progress: p, record } = data
  const close = () => setOpen(null)
  const saved = (next: HighSchoolRecord) => { setState({ studentId, data: next, none: false }); close(); notify('The record was saved.', 'success') }
  const remove = (title: string, message: ReactNode, act: () => Promise<HighSchoolRecord>) => setConfirm({
    title, message, confirmLabel: 'Delete', tone: 'danger',
    onConfirm: async () => { try { saved(await act()) } catch (err) { notify(wordsOf(err, "It couldn't be deleted. Try again."), 'error') } },
  })
  const toDo = leftToDo(p)
  const hoursDone = p.other.find((r) => r.id === 'hours')

  const menuFor = (a: CourseAttempt): MenuItem[] => [
    ...(['left', 'withdrawn', 'void'].includes(a.status) ? [{ key: 'leaving', label: 'What leaving was…', onSelect: () => setOpen({ kind: 'leaving', attempt: a }) }] : []),
    ...(a.creditEarned > 0 && a.source !== 'equivalent' ? [{ key: 'counts', label: 'Counts toward…', onSelect: () => setOpen({ kind: 'counts', attempt: a }) }] : []),
    ...(takesNotes(a) ? [{ key: 'notes', label: 'Transcript note…', onSelect: () => setOpen({ kind: 'notes', attempt: a }) }] : []),
    ...(a.corrections > 0 ? [{ key: 'corrections', label: 'What was changed', onSelect: () => setOpen({ kind: 'corrections', attempt: a }) }] : []),
    ...(a.source !== 'class' ? [
      { key: 'edit', label: 'Edit', icon: PencilSquareIcon, onSelect: () => setOpen({ kind: 'prior', attempt: a }) },
      { key: 'delete', label: 'Delete', icon: TrashIcon, danger: true, onSelect: () => remove('Delete these credits?', <><strong>{a.title}</strong> comes off {data.name}’s record.</>, () => deletePriorCredit(studentId, a.attemptId)) },
    ] : []),
  ]

  return (
    <div className="space-y-5">
      <Card
        title="Toward the diploma"
        subtitle={p.rules?.label}
        action={<button type="button" onClick={() => setOpen({ kind: 'details' })} className={textButton}><PencilSquareIcon className="h-4 w-4" aria-hidden /> Record details</button>}
      >
        <p className="text-lg font-semibold text-slate-900">{record.diplomaOn ? `Diploma granted ${dayWords(record.diplomaOn)}` : progressLine(p)}</p>
        {!record.diplomaOn && (
          <p className="mt-1 text-sm text-slate-600">
            {p.ready ? 'Everything is met. The principal grants the diploma: put the date in Record details.' : `Still to go: ${toDo.length ? toDo.join(', ') : 'the compulsory credits below'}.`}
          </p>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Meter label="Credits" done={p.credits.earned} needed={p.credits.needed} />
          {hoursDone && <Meter label="Community hours" done={hoursDone.done ?? 0} needed={hoursDone.needed ?? 0} />}
        </div>
        {p.scholarTotal !== null && <p className="mt-3 text-sm text-slate-600">Best six Grade 12 credits: {p.scholarTotal} of 600{p.scholarTotal >= 480 ? ', an Ontario Scholar' : ''}.</p>}
      </Card>

      <Card
        title="Courses"
        flush
        action={<button type="button" onClick={() => setOpen({ kind: 'prior', attempt: null })} className={textButton}><PlusIcon className="h-4 w-4" aria-hidden /> Add credits from before</button>}
      >
        {data.undecided.length > 0 && (
          <p className="mx-6 mb-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
            {data.undecided.length === 1 ? 'One course was left' : `${data.undecided.length} courses were left`} and nobody has said what that was. Until then it isn’t on a transcript.
          </p>
        )}
        {byYear(data.attempts).length === 0 && <p className="px-6 pb-6 text-sm text-slate-500">No courses yet. They appear once the student is in a class of a course.</p>}
        {byYear(data.attempts).map(({ year, attempts }) => (
          <section key={year} aria-label={year} className="pb-3">
            <h3 className="px-6 pb-1 pt-2 text-sm font-semibold text-slate-900">{year}</h3>
            <ul>
              {attempts.map((a) => {
                const status = attemptStatus(a, p.repeated)
                const fills = requirementOf(data, a.attemptId)
                const items = menuFor(a)
                return (
                  <li key={a.attemptId} className="flex items-center gap-3 border-t border-line px-6 py-2.5 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-slate-900">{a.code && <span className="mr-2">{a.code}</span>}{a.title}</span>
                      <span className="block text-slate-500">
                        {[earnedWords(a), fills && `${a.substitution ? 'Substituted for' : 'Counts as'} ${fills}`, a.otherSchool, a.markCorrected && 'Mark corrected'].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className={`w-12 text-right font-semibold tabular-nums text-slate-900 ${a.mark === null ? 'hidden sm:block' : ''}`}>{a.mark === null ? '' : `${a.mark}%`}</span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${TONE[status.tone]}`}>{status.label}</span>
                    <span className={`w-9 shrink-0 ${items.length === 0 ? 'hidden sm:block' : ''}`}>{items.length > 0 && <MenuButton label={`More for ${a.code ?? a.title}`} items={items} />}</span>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </Card>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card title="Compulsory credits" subtitle={p.compulsory.granted > 0 ? `${p.compulsory.granted} granted as equivalent fill any of these` : undefined} flush>
          <ul className="pb-2">
            {p.compulsory.slots.map((s) => {
              const met = s.earned >= s.needed
              return (
                <li key={s.id} className="flex items-start gap-2.5 border-t border-line px-6 py-2 text-sm">
                  <CheckCircleIcon className={`mt-0.5 h-4 w-4 shrink-0 ${met ? 'text-emerald-600' : 'text-slate-300'}`} aria-hidden />
                  <span className={`min-w-0 flex-1 ${met ? 'text-slate-900' : 'text-slate-600'}`}>{s.label}</span>
                  <span className="shrink-0 text-right text-slate-500">
                    {s.courses.map((id) => data.attempts.find((a) => a.attemptId === id)?.code).filter(Boolean).join(', ') || (met ? '' : s.needed === 1 ? 'To do' : `${s.earned} of ${s.needed}`)}
                  </span>
                </li>
              )
            })}
          </ul>
        </Card>

        <div className="space-y-5">
          <Card title="Other requirements" flush>
            <ul className="pb-2">
              {p.other.filter((r) => r.id !== 'hours').map((r) => (
                <li key={r.id} className="flex items-center gap-2.5 border-t border-line px-6 py-2 text-sm">
                  <CheckCircleIcon className={`h-4 w-4 shrink-0 ${r.met ? 'text-emerald-600' : 'text-slate-300'}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-slate-900">{r.label}</span>
                    <span className="block text-slate-500">{[r.how ?? (r.needed ? `${r.done} of ${r.needed}` : r.met ? 'Met by a course' : 'Not met yet'), r.metOn && dayWords(r.metOn)].filter(Boolean).join(', ')}</span>
                  </span>
                  <button type="button" title="Edit" aria-label={`Edit ${r.label}`} onClick={() => setOpen({ kind: 'requirement', id: r.id as RequirementId, label: r.label })} className={iconButton}><PencilSquareIcon className="h-4 w-4" aria-hidden /></button>
                </li>
              ))}
            </ul>
          </Card>

          <Card
            title="Community hours"
            subtitle={hoursDone ? `${hoursDone.done} of ${hoursDone.needed} hours` : undefined}
            flush
            action={<button type="button" onClick={() => setOpen({ kind: 'hours', entry: null })} className={textButton}><PlusIcon className="h-4 w-4" aria-hidden /> Add</button>}
          >
            {data.hours.length === 0 && <p className="px-6 pb-5 text-sm text-slate-500">None yet.</p>}
            <ul className="pb-2">
              {data.hours.map((h) => (
                <li key={h.entryId} className="flex items-center gap-2 border-t border-line px-6 py-2 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-900">{h.activity}</span>
                    <span className="block truncate text-slate-500">{[dayWords(h.doneOn), h.organization].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="font-semibold tabular-nums text-slate-900">{h.hours} h</span>
                  <button type="button" title="Edit" aria-label={`Edit ${h.activity}`} onClick={() => setOpen({ kind: 'hours', entry: h })} className={iconButton}><PencilSquareIcon className="h-4 w-4" aria-hidden /></button>
                  <button type="button" title="Delete" aria-label={`Delete ${h.activity}`} onClick={() => remove('Delete these hours?', <><strong>{h.hours} hours</strong> of {h.activity} come off the record.</>, () => deleteCommunityHours(studentId, h.entryId))} className={iconButton}><TrashIcon className="h-4 w-4" aria-hidden /></button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <TranscriptCard
        data={data}
        onDetails={() => setOpen({ kind: 'details' })}
        onEditStudent={onEditStudent}
        onLeaving={() => { const a = data.attempts.find((x) => x.status === 'left' && canWithdraw(x)); if (a) setOpen({ kind: 'leaving', attempt: a }) }}
        onJoined={() => void load()}
      />

      {open?.kind === 'details' && <DetailsDialog data={data} onClose={close} onSaved={saved} />}
      {open?.kind === 'prior' && <PriorCreditDialog data={data} attempt={open.attempt} onClose={close} onSaved={saved} />}
      {open?.kind === 'hours' && <HoursDialog data={data} entry={open.entry} onClose={close} onSaved={saved} />}
      {open?.kind === 'requirement' && <RequirementDialog data={data} requirement={open.id} label={open.label} onClose={close} onSaved={saved} />}
      {open?.kind === 'leaving' && <LeavingDialog data={data} attempt={open.attempt} onClose={close} onSaved={saved} />}
      {open?.kind === 'counts' && <CountsAsDialog data={data} attempt={open.attempt} onClose={close} onSaved={saved} />}
      {open?.kind === 'notes' && <NotesDialog data={data} attempt={open.attempt} onClose={close} onSaved={saved} />}
      {open?.kind === 'corrections' && <CorrectionsDialog attempt={open.attempt} onClose={close} />}
      <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />
    </div>
  )
}
