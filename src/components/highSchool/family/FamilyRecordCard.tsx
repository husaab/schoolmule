'use client'
// A Grade 9 to 12 student's credits and progress toward the diploma, as the
// family sees them: one card on the parent's Grades page and on the student's
// own, and everything behind it in a dialog. Nothing shows until there is a
// record, or where the school keeps it to itself.

import { useEffect, useState } from 'react'
import Modal from '@/components/shared/modal'
import { ModalBody, ModalHeader } from '@/components/shared/modalKit'
import { dayWords } from '@/lib/courseMarks'
import { attemptStatus, byYear, coursesLine, earnedWords, leftToDo, progressLine, countsWords } from '@/lib/highSchoolRecord'
import type { FamilyRecord } from '@/services/types/highSchool'
import { ATTEMPT_TONE, CompulsoryList, Meter, OtherRequirements } from '../record/pieces'

const LOOK = {
  parent: { card: 'rounded-2xl border border-stone-200/70 bg-white p-5 shadow-sm', bar: 'bg-amber-600', button: 'bg-amber-700 text-white hover:bg-amber-800' },
  student: { card: 'rounded-[18px] border border-slate-200/70 bg-white p-[22px]', bar: 'bg-indigo-600', button: 'bg-indigo-700 text-white hover:bg-indigo-800' },
}

interface FamilyRecordCardProps {
  /** Changes when another student or year is shown. */
  of: string
  load: () => Promise<FamilyRecord | null>
  tone: keyof typeof LOOK
}

export default function FamilyRecordCard({ of, load, tone }: FamilyRecordCardProps) {
  const [state, setState] = useState<{ of: string; record: FamilyRecord | null; failed: boolean } | null>(null)
  const [open, setOpen] = useState(false)
  const [again, setAgain] = useState(0)
  useEffect(() => {
    let live = true
    load().then((record) => { if (live) setState({ of, record, failed: false }) }, () => { if (live) setState({ of, record: null, failed: true }) })
    return () => { live = false }
    // `of` says which record `load` reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [of, again])

  const look = LOOK[tone]
  if (state?.of !== of) return null
  if (state.failed) {
    return <section className={look.card}><p className="text-sm text-slate-600">The credits couldn’t be loaded. <button type="button" onClick={() => setAgain((n) => n + 1)} className="cursor-pointer font-medium text-slate-900 underline">Try again</button></p></section>
  }
  const r = state.record
  if (!r) return null
  const p = r.progress
  const hours = p.other.find((o) => o.id === 'hours')
  const toDo = leftToDo(p)

  return (
    <section className={look.card} aria-label={r.grantsCredits ? 'Toward the diploma' : 'High school courses'}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-base font-semibold text-slate-900">{r.grantsCredits ? 'Toward the diploma' : 'High school courses'}</h3>
          <p className="mt-0.5 text-sm text-slate-600">
            {!r.grantsCredits ? coursesLine(r.attempts) : r.diplomaOn ? `Diploma granted ${dayWords(r.diplomaOn)}` : progressLine(p)}
          </p>
        </div>
        <button type="button" onClick={() => setOpen(true)} className={`cursor-pointer rounded-xl px-4 py-2 text-sm font-medium ${look.button}`}>{r.grantsCredits ? 'See credits and courses' : 'See every course'}</button>
      </div>
      {r.grantsCredits && !r.diplomaOn && (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Meter label="Credits" done={p.credits.earned} needed={p.credits.needed} bar={look.bar} />
            {hours && <Meter label="Community hours" done={hours.done ?? 0} needed={hours.needed ?? 0} bar={look.bar} />}
          </div>
          <p className="mt-3 text-sm text-slate-600">{p.ready ? 'Every requirement is met. The school grants the diploma.' : toDo.length > 0 ? `Still to go: ${toDo.join(', ')}.` : ''}</p>
        </>
      )}
      {open && <RecordDialog record={r} onClose={() => setOpen(false)} />}
    </section>
  )
}

const H = ({ children }: { children: React.ReactNode }) => <h3 className="pb-1.5 text-base font-semibold text-slate-900">{children}</h3>

function RecordDialog({ record: r, onClose }: { record: FamilyRecord; onClose: () => void }) {
  const p = r.progress
  const hours = p.other.find((o) => o.id === 'hours')
  return (
    <Modal isOpen onClose={onClose} size="2xl">
      <ModalHeader title={r.grantsCredits ? 'Credits and courses' : 'High school courses'} subtitle={`${r.name}, Grade ${r.grade}`} />
      <ModalBody>
        <section>
          <H>Courses</H>
          {byYear(r.attempts).length === 0 && <p className="text-sm text-slate-500">No courses yet.</p>}
          {byYear(r.attempts).map(({ year, attempts }) => (
            <section key={year} aria-label={year} className="pb-3">
              <h4 className="pb-1 text-sm font-medium text-slate-500">{year}</h4>
              <ul>
                {attempts.map((a) => {
                  const status = attemptStatus(a, p.repeated)
                  const counts = countsWords(r, a)
                  const about = [r.grantsCredits && earnedWords(a), counts, a.otherSchool].filter(Boolean).join(' · ')
                  return (
                    <li key={a.attemptId} className="flex items-center gap-3 border-t border-line py-2.5 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-slate-900">{a.code && <span className="mr-2">{a.code}</span>}{a.title}</span>
                        {about && <span className="block text-slate-500">{about}</span>}
                      </span>
                      {a.mark !== null && <span className="w-12 text-right font-semibold tabular-nums text-slate-900">{a.mark}%</span>}
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${ATTEMPT_TONE[status.tone]}`}>{status.label}</span>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          {r.attempts.some((a) => a.markToCome) && <p className="text-sm text-slate-500">A final mark and its credit show here once the school has sent the report card.</p>}
        </section>

        {r.grantsCredits && (
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <section><H>Compulsory credits</H><CompulsoryList pad="" slots={p.compulsory.slots} codeOf={(id) => r.attempts.find((a) => a.attemptId === id)?.code} /></section>
            <section><H>Other requirements</H><OtherRequirements pad="" other={p.other} /></section>
          </div>
        )}
        {(r.grantsCredits || r.hours.length > 0) && (
          <section>
            <H>Community hours{hours && <span className="ml-2 text-sm font-normal text-slate-500">{hours.done} of {hours.needed}</span>}</H>
            {r.hours.length === 0 && <p className="text-sm text-slate-500">None recorded yet. The school adds them once it has the signed form.</p>}
            <ul>
              {r.hours.map((h) => (
                <li key={h.entryId} className="flex items-center gap-3 border-t border-line py-2 text-sm">
                  <span className="min-w-0 flex-1"><span className="block text-slate-900">{h.activity}</span><span className="block text-slate-500">{[dayWords(h.doneOn), h.organization].filter(Boolean).join(' · ')}</span></span>
                  <span className="font-semibold tabular-nums text-slate-900">{h.hours} h</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </ModalBody>
    </Modal>
  )
}
