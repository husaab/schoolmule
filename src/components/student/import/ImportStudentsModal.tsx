'use client'

// Students → Import students: one file of students, in a dialog over the list.
// Drop it in, check which column goes where (AI matched them), look over who is
// new, import. It is the list import (components/listImport) with everything
// but students left out, so it is in "Your imports" too, and can be undone.

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import { ArrowUturnLeftIcon, CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import SaveStatusPill from '@/components/classroom/SaveStatusPill'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import { HeldBack, WorthALook } from '@/components/listImport/CheckProblems'
import DoneProblems from '@/components/listImport/DoneProblems'
import ListDropZone from '@/components/listImport/ListDropZone'
import NewPeople from '@/components/listImport/NewPeople'
import Said from '@/components/listImport/Said'
import SheetCard from '@/components/listImport/SheetCard'
import SheetNotes from '@/components/listImport/SheetNotes'
import UndoneNote from '@/components/listImport/UndoneNote'
import YearWarning from '@/components/listImport/YearWarning'
import { discardRequest, undoRequest, type UndoOutcome } from '@/components/listImport/requests'
import { useImport } from '@/components/listImport/useImport'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import Stepper from '@/components/shared/Stepper'
import { IMPORT_PATH, alreadyHere, canUndo, checkBlocker, importBlocker, kindCount, listCounts, sheetTitle, splitProblems } from '@/lib/listImport'
import { holdsMore, leftOutSheets, matchedLine } from '@/lib/studentListImport'
import { deleteBatch } from '@/services/listImportService'
import type { ImportBatch } from '@/services/types/listImport'
import { useSelectedYear } from '@/store/useSchoolYearStore'

const TITLE = 'Import students'
const STEPS = ['Choose a file', 'Match columns', 'Review']
const number = (n: number) => n.toLocaleString('en-CA')

/**
 * A step's heading, which takes the keyboard and brings the dialog back to its
 * top when the step opens, so nobody imports past what is said there. Give each
 * step's its own key: the steps look alike to React, which would keep the one
 * that is there.
 */
function StepHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    ref.current?.closest('.overflow-y-auto')?.scrollTo({ top: 0 })
    ref.current?.focus({ preventScroll: true })
  }, [])
  return <h3 ref={ref} tabIndex={-1} className="font-display text-lg font-semibold text-slate-900 focus:outline-none">{children}</h3>
}

const Trouble = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
    <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
    <span className="min-w-0 break-words">{children}</span>
  </p>
)

interface StepsProps {
  found: ImportBatch
  /** It reads like a list of students. */
  sure: boolean
  /** What the dialog's own ways out (the cross, Escape, outside it) do. */
  leaveRef: RefObject<() => void>
  onClose: () => void
  onAnother: () => void
  onChanged: () => void
}

function Steps({ found, sure, leaveRef, onClose, onAnother, onChanged }: StepsProps) {
  const { batch: now, headingsFoundIn, missing, check, changes, outdated, unread, busy, error, touched, nothingUndone, inDoubt, edits, runCheck, apply, backToFound, afterUndo } = useImport(found.batchId, found)
  const batch = now ?? found
  const { status, sheets } = batch
  const [asking, setAsking] = useState<ConfirmRequest | null>(null)
  const blockerId = useId()

  // It came in, or was undone: the list behind the dialog is out of date.
  useEffect(() => { if (status !== 'draft') onChanged() }, [status, onChanged])

  /** Nothing was brought in, so nothing of it is kept. What was corrected by hand isn't lost without asking. */
  const discard = (then: () => void) => {
    if (busy) return
    if (status !== 'draft' || missing) return then()
    // It may have come in: look at the list, and take nothing away.
    if (inDoubt) {
      onChanged()
      return then()
    }
    if (!touched) {
      void deleteBatch(batch.batchId).catch(() => {})
      return then()
    }
    setAsking({
      ...discardRequest(batch, () => { edits.cancel(); then() }),
      title: 'Stop this import?',
      message: 'Nothing has been added to your school. The columns you matched here are lost.',
      confirmLabel: 'Stop importing',
    })
  }
  useEffect(() => { leaveRef.current = () => discard(onClose) })

  /** Said to the page too: the dialog may be closed before the answer comes. */
  const undone = (outcome: UndoOutcome) => {
    afterUndo(outcome)
    if (outcome.undone) onChanged()
  }

  const wayBack = (
    <button type="button" disabled={busy !== null} onClick={backToFound} className="cursor-pointer rounded font-medium text-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60">
      Back to your columns
    </button>
  )
  const confirm = <ConfirmActionModal request={asking} onClose={() => setAsking(null)} />

  if (missing) {
    return (
      <>
        <ModalHeader title={TITLE} />
        <ModalBody>
          <StepHeading key="missing">This import is no longer here</StepHeading>
          <p className="text-sm text-slate-600">It may have been finished or thrown away somewhere else. Choose the file again to start over.</p>
        </ModalBody>
        <ModalFooter><Button onClick={onAnother}>Choose a file</Button></ModalFooter>
      </>
    )
  }

  if (status !== 'draft') {
    const made = listCounts(batch)?.students ?? 0
    const gone = status === 'undone'
    return (
      <>
        <ModalHeader title={TITLE} />
        <ModalBody>
          <div className="flex items-center gap-2.5">
            {gone ? <ArrowUturnLeftIcon className="h-6 w-6 shrink-0 text-slate-500" aria-hidden="true" /> : <CheckCircleIcon className="h-7 w-7 shrink-0 text-emerald-700" aria-hidden="true" />}
            <StepHeading key={status}>{gone ? 'This import was undone' : `${kindCount('students', made)} added`}</StepHeading>
          </div>
          {gone ? <UndoneNote undone={batch.undone ?? null} /> : (
            <>
              <p className="text-sm text-slate-600">
                Something not right? You can undo this for 30 days, here or under <Link href={IMPORT_PATH} className="font-medium text-accent hover:text-accent-strong">Bring in your lists</Link>.
              </p>
              {nothingUndone && <UndoneNote undone={nothingUndone} nothing />}
              <DoneProblems batch={batch} />
            </>
          )}
        </ModalBody>
        <ModalFooter>
          {!gone && canUndo(batch, new Date()) && <Button variant="secondary" onClick={() => setAsking(undoRequest(batch, undone))}>Undo</Button>}
          <Button onClick={onClose}>Done</Button>
        </ModalFooter>
        {confirm}
      </>
    )
  }

  const others = leftOutSheets(sheets)
  if (check) {
    const { create, problems: out } = check.counts.students
    const here = alreadyHere(check, 'students')
    const blocker = holdsMore(check) ? 'This import was changed in another window. Go back and choose the file again.' : outdated ? null : importBlocker(check, sheets)
    const { notes } = splitProblems(check.problems)
    return (
      <>
        <ModalHeader title={TITLE} />
        <ModalBody>
          <Stepper steps={STEPS} at={2} />
          <div>
            <StepHeading key="review">{create ? kindCount('students', create).replace('student', 'new student') : 'No new students'}</StepHeading>
            <div className="mt-1 space-y-1 text-sm text-slate-600">
              {create > 0 && <p>Nothing is added until you press Import.</p>}
              {here.sure > 0 && <p>{number(here.sure)} already at your school. Their details stay as they are.</p>}
              {check.enrolSummary && <p>{check.enrolSummary}</p>}
              {others && <p><Said>{others}</Said></p>}
              <SheetNotes notes={notes} sheets={sheets} />
            </div>
          </div>
          {outdated && <Trouble><Said>{outdated}</Said></Trouble>}
          {changes && !outdated && (
            <div role="status" className="rounded-lg bg-side px-4 py-3 text-sm text-slate-700">
              <p className="font-medium text-slate-900">What changed since you last checked</p>
              <ul className="mt-1 space-y-0.5 break-words">{changes.map((change, i) => <li key={i}><Said>{change}</Said></li>)}</ul>
            </div>
          )}
          {/* What needs a look comes before the names: the button is always in sight, so nothing may hide under a long list. */}
          {(out > 0 || check.problems.length > 0) && (
            <div className="*:first:mt-0">
              <HeldBack check={check} sheets={sheets} wayBack={wayBack} />
              <WorthALook check={check} sheets={sheets} wayBack={wayBack} inStudents />
            </div>
          )}
          {check.newStudents.length > 0 && <NewPeople kind="students" people={check.newStudents} total={check.newStudentsTotal} />}
        </ModalBody>
        <ModalFooter>
          <p id={blockerId} role={error ? 'alert' : busy ? 'status' : undefined} className={`mr-auto min-w-0 break-words text-sm ${error ? 'text-rose-700' : 'text-slate-600'}`}>
            {error ?? (busy === 'apply' ? 'This can take a minute. Keep this open.' : blocker)}
          </p>
          <Button variant="secondary" disabled={busy !== null} onClick={backToFound}>Back</Button>
          {outdated
            ? <Button loading={busy === 'check'} onClick={() => void runCheck()}>Check again</Button>
            : <Button loading={busy === 'apply'} disabled={blocker !== null} aria-describedby={blocker ? blockerId : undefined} onClick={() => void apply()}>{create ? `Import ${kindCount('students', create)}` : 'Import'}</Button>}
        </ModalFooter>
        {confirm}
      </>
    )
  }

  const settling = sheets.some((s) => edits.startingOver(s.sheetId))
  const unsaved = edits.status === 'error'
  const blocker = unsaved ? 'Your last change didn’t save. Press Retry at the top.' : settling ? 'One moment.' : checkBlocker(sheets)
  return (
    <>
      <ModalHeader title={TITLE} actions={touched && <SaveStatusPill status={edits.status} onRetry={() => void edits.retry()} />} />
      <ModalBody>
        <Stepper steps={STEPS} at={1} />
        <div>
          <StepHeading key="match">Match your columns</StepHeading>
          <p className="mt-1 text-sm text-slate-600">{matchedLine(sheets)}</p>
          {others && <p className="mt-1 text-sm text-slate-600"><Said>{others}</Said> For staff and classes, use <Link href={IMPORT_PATH} className="font-medium text-accent hover:text-accent-strong">Bring in your lists</Link>.</p>}
        </div>
        {!sure && <Trouble>This file doesn’t look like a list of students. If it is one, check where each column goes.</Trouble>}
        {sheets.map((sheet) => (
          <SheetCard
            key={sheet.sheetId}
            sheet={sheet}
            title={sheetTitle(sheet, sheets)}
            headingsFoundIn={headingsFoundIn[sheet.sheetId]}
            startingOver={edits.startingOver(sheet.sheetId)}
            failed={unsaved}
            locked={busy === 'check'}
            unread={unread[sheet.sheetId]}
            studentsOnly={sheets.length > 1 ? 'several sheets' : 'one sheet'}
            onChange={(patch) => edits.change(sheet.sheetId, patch)}
          />
        ))}
      </ModalBody>
      <ModalFooter>
        <p id={blockerId} role={error ? 'alert' : undefined} className={`mr-auto min-w-0 break-words text-sm ${error ? 'text-rose-700' : 'text-slate-600'}`}>{error ?? blocker}</p>
        <Button variant="secondary" disabled={busy !== null} onClick={() => discard(onAnother)}>Another file</Button>
        <Button loading={busy === 'check'} disabled={blocker !== null} aria-describedby={blocker ? blockerId : undefined} onClick={() => void runCheck()}>Continue</Button>
      </ModalFooter>
      {confirm}
    </>
  )
}

function Content({ leaveRef, onClose, onChanged }: Pick<StepsProps, 'leaveRef' | 'onClose' | 'onChanged'>) {
  const [read, setRead] = useState<{ batch: ImportBatch; sure: boolean } | null>(null)
  const year = useSelectedYear()
  useEffect(() => { if (!read) leaveRef.current = onClose })
  if (read) return <Steps key={read.batch.batchId} found={read.batch} sure={read.sure} leaveRef={leaveRef} onClose={onClose} onAnother={() => setRead(null)} onChanged={onChanged} />
  return (
    <>
      <ModalHeader title={TITLE} subtitle={year && `For the ${year.label} school year`} />
      <ModalBody>
        <Stepper steps={STEPS} at={0} />
        <YearWarning year={year && { id: year.schoolYearId, label: year.label }} otherwise="To use another year, close this and choose it at the top of the menu first." />
        <ListDropZone onStudents={(batch, sure) => setRead({ batch, sure })} />
      </ModalBody>
    </>
  )
}

interface Props {
  isOpen: boolean
  onClose: () => void
  /** Students were added, or an import was undone. */
  onChanged: () => void
}

export default function ImportStudentsModal({ isOpen, onClose, onChanged }: Props) {
  const leaveRef = useRef(onClose)
  return (
    <Modal isOpen={isOpen} onClose={() => leaveRef.current()} closeOnEscape ariaLabel={TITLE} style="w-full max-w-3xl" maxHeightClass="max-h-[90vh]">
      <Content leaveRef={leaveRef} onClose={onClose} onChanged={onChanged} />
    </Modal>
  )
}
