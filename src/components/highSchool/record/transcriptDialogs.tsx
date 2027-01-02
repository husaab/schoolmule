'use client'
// Issuing a transcript (look at it, say who it is for, then print it on the
// Ministry's form), and deciding whether two records are one student's.

import { useState, type FormEvent } from 'react'
import Modal from '@/components/shared/modal'
import { Button, Field, FieldRow, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { dayWords } from '@/lib/courseMarks'
import { boxLines, lookalikeLine } from '@/lib/transcript'
import { issueTranscript, joinRecord, keepRecordsApart } from '@/services/highSchoolService'
import type { LookalikeRecord, Transcript, TranscriptIssue } from '@/services/types/highSchool'
import { wordsOf } from '../words'

const Refusal = ({ children }: { children: string }) => <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900">{children}</p>

/** Where the Ministry's blank transcript form is ordered (Ministry memo, March 10, 2022). */
const FORMS_URL = 'https://moed.printreserve.com'

interface IssueDialogProps {
  name: string
  studentId: string
  transcript: Transcript
  onClose: () => void
  onIssued: () => void
  onPrint: (issue: TranscriptIssue) => void
}

export function IssueDialog({ name, studentId, transcript, onClose, onIssued, onPrint }: IssueDialogProps) {
  const [issuedTo, setIssuedTo] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [issued, setIssued] = useState<TranscriptIssue | null>(null)
  const { contents: c, stamp } = transcript

  const issue = async (e: FormEvent) => {
    e.preventDefault()
    if (!issuedTo.trim()) return
    setBusy(true)
    setError(null)
    try {
      setIssued(await issueTranscript(studentId, { issuedTo: issuedTo.trim(), reason: reason.trim(), stamp }))
      onIssued()
    } catch (err) {
      setError(wordsOf(err, 'It couldn’t be issued. Try again.'))
      onIssued() // the record may have changed under it: the page behind shows how it is now
    } finally {
      setBusy(false)
    }
  }

  if (issued) {
    return (
      <Modal isOpen onClose={onClose} size="md">
        <ModalHeader title="The transcript is issued" subtitle={`For ${issued.issuedTo}. SchoolMule keeps this exact copy.`} />
        <ModalBody>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
            <li>Put the Ministry’s blank transcript form in the printer. Schools order it from the <a href={FORMS_URL} target="_blank" rel="noreferrer" className="font-medium text-accent hover:text-accent-strong">Ministry’s forms printer</a>.</li>
            <li>Print it on its side (landscape) at actual size, not “fit to page”.</li>
            <li>The principal signs it in the Authorization box.</li>
          </ol>
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
          <Button type="button" onClick={() => onPrint(issued)}>Open it to print</Button>
        </ModalFooter>
      </Modal>
    )
  }
  return (
    <Modal isOpen onClose={onClose} size="2xl">
      <form onSubmit={issue}>
        <ModalHeader title={`Issue a transcript for ${name}`} subtitle={`${c.student.lastName}, ${c.student.givenNames} · OEN ${c.student.oen}`} />
        <ModalBody>
          <FieldRow>
            <Field label="Who is it for?" htmlFor="transcript-to" required>
              <input id="transcript-to" value={issuedTo} maxLength={200} onChange={(e) => setIssuedTo(e.target.value)} className={inputClass} placeholder="The student, or a school’s name" />
            </Field>
            <Field label="Why" htmlFor="transcript-why" hint="Optional, for your own records.">
              <input id="transcript-why" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={inputClass} placeholder="e.g. Moving schools" />
            </Field>
          </FieldRow>
          <section aria-label="What it says">
            <h3 className="mb-2 text-sm font-semibold text-slate-900">Check what it says</h3>
            <div className="max-h-[42vh] overflow-auto rounded-xl border border-line">
              <table className="w-full min-w-[34rem] text-sm">
                <thead className="sticky top-0 bg-white text-left text-slate-500">
                  <tr>{['Date', 'Course', 'Mark', 'Credit', 'Compulsory', 'Note'].map((h) => <th key={h} scope="col" className={`border-b border-line px-3 py-2 font-medium ${h === 'Date' || h === 'Course' ? '' : 'text-center'}`}>{h}</th>)}</tr>
                </thead>
                <tbody className="tabular-nums text-slate-900">
                  {c.rows.map((r, i) => (
                    <tr key={i} className="border-b border-line last:border-b-0">
                      <td className="whitespace-nowrap px-3 py-1.5 text-slate-600">{r.year}/{r.month}</td>
                      <td className="px-3 py-1.5"><span className="mr-2 font-medium">{r.code}</span>{r.title}</td>
                      {[r.mark, r.credit, r.compulsory, r.note].map((v, k) => <td key={k} className="px-3 py-1.5 text-center">{v}</td>)}
                    </tr>
                  ))}
                </tbody>
                <tfoot className="sticky bottom-0 bg-white font-semibold text-slate-900">
                  <tr><td colSpan={3} className="border-t border-line px-3 py-2">Total credits</td><td className="border-t border-line px-3 py-2 text-center">{c.totals.credits}</td><td className="border-t border-line px-3 py-2 text-center">{c.totals.compulsory}</td><td className="border-t border-line" /></tr>
                </tfoot>
              </table>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
              {boxLines(c).map((b) => <div key={b.label}><dt className="text-slate-500">{b.label}</dt><dd className="font-medium text-slate-900">{b.value}</dd></div>)}
            </dl>
            {c.diploma && <p className="mt-3 text-sm text-slate-900">{c.diploma.name}, {dayWords(c.diploma.on)}</p>}
          </section>
          {error && <Refusal>{error}</Refusal>}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={!issuedTo.trim()} title={issuedTo.trim() ? undefined : 'Say who it is for'}>Issue</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}

interface SameStudentDialogProps {
  studentId: string
  name: string
  other: LookalikeRecord
  onClose: () => void
  onDone: (joined: boolean) => void
}

export function SameStudentDialog({ studentId, name, other, onClose, onDone }: SameStudentDialogProps) {
  const [busy, setBusy] = useState<'join' | 'apart' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const decide = async (what: 'join' | 'apart') => {
    setBusy(what)
    setError(null)
    try {
      await (what === 'join' ? joinRecord : keepRecordsApart)(studentId, other.recordId)
      onDone(what === 'join')
    } catch (err) {
      setError(wordsOf(err, 'That couldn’t be saved. Try again.'))
      setBusy(null)
    }
  }
  return (
    <Modal isOpen onClose={onClose} size="md">
      <ModalHeader title="Is this the same student?" subtitle={`${name} and the student below have the same education number, or the same name and birth date.`} />
      <ModalBody>
        <div className="rounded-xl border border-line px-4 py-3 text-sm">
          <p className="font-semibold text-slate-900">{other.name}</p>
          <p className="text-slate-600">{lookalikeLine(other, dayWords)}</p>
        </div>
        <p className="text-sm text-slate-600">If it is, join the records: their courses, community hours and transcripts come together in one. That can’t be undone.</p>
        {error && <Refusal>{error}</Refusal>}
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" loading={busy === 'apart'} disabled={busy !== null} onClick={() => void decide('apart')}>Different students</Button>
        <Button type="button" loading={busy === 'join'} disabled={busy !== null} onClick={() => void decide('join')}>Join the records</Button>
      </ModalFooter>
    </Modal>
  )
}
