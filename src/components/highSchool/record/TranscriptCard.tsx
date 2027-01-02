'use client'
// The transcript on a student's High school tab: what still stops it, an
// unofficial copy at any time, issuing one, and every one issued so far. Not
// there at all for a school that can't grant Ontario credits.

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMediaViewer } from '@/components/media/useMediaViewer'
import { Button } from '@/components/shared/modalKit'
import { Card } from '@/components/student/profile/ui'
import { useAccess } from '@/hooks/useAccess'
import { dayWords } from '@/lib/courseMarks'
import { canIssue, FIX_LABEL, fixOf, transcriptLine, waitingLine, type ProblemFix } from '@/lib/transcript'
import { getTranscript, transcriptPdf } from '@/services/highSchoolService'
import type { HighSchoolRecord, LookalikeRecord, Transcript, TranscriptIssue } from '@/services/types/highSchool'
import { useNotificationStore } from '@/store/useNotificationStore'
import { wordsOf } from '../words'
import { IssueDialog, SameStudentDialog } from './transcriptDialogs'

interface TranscriptCardProps {
  data: HighSchoolRecord
  onDetails: () => void
  onEditStudent?: () => void
  onLeaving: () => void
  /** Two records became one: the whole tab changed. */
  onJoined: () => void
}

const textButton = 'cursor-pointer text-sm font-medium text-accent hover:text-accent-strong'

export default function TranscriptCard({ data, onDetails, onEditStudent, onLeaving, onJoined }: TranscriptCardProps) {
  const notify = useNotificationStore((s) => s.showNotification)
  const router = useRouter()
  const maySetUp = useAccess().can('school_setup')
  const media = useMediaViewer()
  const [state, setState] = useState<{ of: string; transcript: Transcript | null; failed: boolean } | null>(null)
  const [open, setOpen] = useState<{ kind: 'issue' } | { kind: 'records'; other: LookalikeRecord } | null>(null)
  const [printing, setPrinting] = useState<string | null>(null)
  const { studentId, name } = data

  const load = useCallback(() => getTranscript(studentId).then(
    (transcript) => setState({ of: studentId, transcript, failed: false }),
    () => setState({ of: studentId, transcript: null, failed: true }),
  ), [studentId])
  // `data` is a new object after every change to the record, and the transcript follows it.
  useEffect(() => { void load() }, [load, data])

  if (state?.of !== studentId) return null
  if (state.failed) {
    return (
      <Card title="Transcript">
        <p className="text-sm text-slate-600">It couldn’t be loaded. <button type="button" onClick={() => void load()} className={textButton}>Try again</button></p>
      </Card>
    )
  }
  const t = state.transcript
  if (!t) return null

  const print = async (issue: TranscriptIssue | null) => {
    const id = issue?.issueId ?? 'copy'
    setPrinting(id)
    try {
      const url = URL.createObjectURL(await transcriptPdf(issue ? { issueId: issue.issueId } : { studentId }))
      const title = issue ? `Transcript of ${name}, issued ${dayWords(issue.issuedOn)}` : `Unofficial transcript of ${name}`
      media.open([{ id, name: title, fileName: `${title}.pdf`, mimeType: 'application/pdf', url }], id, () => URL.revokeObjectURL(url))
    } catch (err) {
      notify(wordsOf(err, 'The transcript couldn’t be printed. Try again.'), 'error')
    } finally {
      setPrinting(null)
    }
  }
  const fixes: Record<ProblemFix, ((others?: LookalikeRecord[]) => void) | undefined> = {
    records: (others) => { if (others?.[0]) setOpen({ kind: 'records', other: others[0] }) },
    details: onDetails, student: onEditStudent, leaving: onLeaving,
    settings: maySetUp ? () => router.push('/admin-panel/school-settings') : undefined,
  }
  const waiting = waitingLine(t.waiting)

  return (
    <>
      <Card title="Transcript" subtitle={transcriptLine(t.contents)}>
        {!t.mayIssue && <p className="mb-4 text-sm text-slate-600">{t.why}</p>}
        {t.mayIssue && t.problems.length > 0 && (
          <section aria-label="Before it can be issued" className="mb-4 rounded-xl bg-amber-50 px-4 py-3">
            <h3 className="text-sm font-semibold text-amber-900">Before it can be issued</h3>
            <ul className="mt-1.5 space-y-1.5">
              {t.problems.map((p) => {
                const fix = fixOf(p)
                const act = fix && fixes[fix]
                return (
                  <li key={p.code} className="flex flex-wrap items-baseline gap-x-3 text-sm text-amber-950">
                    <span>{p.message}</span>
                    {fix && act && <button type="button" onClick={() => act(p.others)} className={textButton}>{FIX_LABEL[fix]}</button>}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {waiting && <p className="mb-4 text-sm text-slate-600">{waiting}</p>}
        <div className="flex flex-wrap gap-2.5">
          {canIssue(t) && <Button type="button" onClick={() => setOpen({ kind: 'issue' })}>Issue a transcript</Button>}
          <Button type="button" variant="secondary" loading={printing === 'copy'} onClick={() => void print(null)}>Unofficial copy</Button>
        </div>

        {t.issues.length > 0 && (
          <section aria-label="Issued" className="mt-5">
            <h3 className="text-sm font-semibold text-slate-900">Issued</h3>
            <ul className="mt-1">
              {t.issues.map((i) => (
                <li key={i.issueId} className="flex items-center gap-3 border-t border-line py-2.5 text-sm first:border-t-0">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-slate-900">{i.issuedTo}</span>
                    <span className="block text-slate-500">{[dayWords(i.issuedOn), i.issuedBy && `by ${i.issuedBy}`, i.reason, !i.current && 'The record has changed since'].filter(Boolean).join(' · ')}</span>
                  </span>
                  {t.mayIssue && <Button type="button" variant="secondary" loading={printing === i.issueId} onClick={() => void print(i)}>Print</Button>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </Card>

      {open?.kind === 'issue' && <IssueDialog name={name} studentId={studentId} transcript={t} onClose={() => setOpen(null)} onIssued={() => void load()} onPrint={(i) => { setOpen(null); void print(i) }} />}
      {open?.kind === 'records' && (
        <SameStudentDialog
          studentId={studentId}
          name={name}
          other={open.other}
          onClose={() => setOpen(null)}
          onDone={(joined) => { setOpen(null); notify(joined ? 'The two records are now one.' : 'Saved. They stay two students.', 'success'); if (joined) onJoined(); else void load() }}
        />
      )}
      {media.viewer}
    </>
  )
}
