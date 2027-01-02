'use client'

// One file of one kind, in a dialog over the page it is for: Students → Import
// students, Users → Import staff and Import parents, Classes → Import classes.
// Drop it in, check which column goes where (AI matched them), look over who is
// new, import, and invite them where they get an account. It is the list import
// with everything else left out, so it is in "Your imports" too, and can be
// undone.

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import { ArrowUturnLeftIcon, CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import SaveStatusPill from '@/components/classroom/SaveStatusPill'
import ConfirmActionModal, { type ConfirmRequest } from '@/components/finance/ConfirmActionModal'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import Stepper from '@/components/shared/Stepper'
import { IMPORT_PATH, alreadyHere, canUndo, checkBlocker, importBlocker, kindCount, linkedLine, listCounts, sheetTitle, splitProblems } from '@/lib/listImport'
import { ONE_KIND, holdsMore, leftOutSheets, matchedLine } from '@/lib/oneKindImport'
import { deleteBatch } from '@/services/listImportService'
import type { ImportBatch, ImportKind } from '@/services/types/listImport'
import { useSelectedYear } from '@/store/useSchoolYearStore'
import { HeldBack, WorthALook } from './CheckProblems'
import ClassPlan from './ClassPlan'
import DoneProblems from './DoneProblems'
import InvitePeople from './InvitePeople'
import ListDropZone from './ListDropZone'
import NewAdmins from './NewAdmins'
import NewPeople from './NewPeople'
import Said from './Said'
import SheetCard from './SheetCard'
import SheetNotes from './SheetNotes'
import UndoneNote from './UndoneNote'
import YearWarning from './YearWarning'
import { discardRequest, undoRequest, type UndoOutcome } from './requests'
import { useImport } from './useImport'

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

/** "12 new parents". */
const newOnes = (kind: ImportKind, n: number) => kindCount(kind, n).replace(/ /, ' new ')
/** What the rows that are here already have to fear. */
const KEPT_AS: Record<ImportKind, string> = {
  students: 'already at your school. Their details stay as they are.',
  staff: 'already at your school. Their accounts stay as they are.',
  parents: 'already linked to their children.',
  classes: 'already in your current term. They stay as they are.',
}
const MAKES_ACCOUNTS: readonly ImportKind[] = ['staff', 'parents']

interface StepsProps {
  kind: ImportKind
  found: ImportBatch
  /** It reads like a list of this kind. */
  sure: boolean
  /** What the dialog's own ways out (the cross, Escape, outside it) do. */
  leaveRef: RefObject<() => void>
  onClose: () => void
  onAnother: () => void
  onChanged: () => void
}

function Steps({ kind, found, sure, leaveRef, onClose, onAnother, onChanged }: StepsProps) {
  const { batch: now, headingsFoundIn, missing, check, changes, outdated, unread, busy, error, touched, nothingUndone, inDoubt, edits, runCheck, apply, backToFound, afterUndo, invited } = useImport(found.batchId, found)
  const batch = now ?? found
  const { status, sheets } = batch
  const { title, unsure } = ONE_KIND[kind]
  const [asking, setAsking] = useState<ConfirmRequest | null>(null)
  const blockerId = useId()

  // It came in, was undone, or its people were invited: the list behind the dialog is out of date.
  const { invitesPending } = batch
  // Only for those: a caller's new function on every render must not count as a change.
  const onChangedRef = useRef(onChanged)
  useEffect(() => { onChangedRef.current = onChanged })
  useEffect(() => { if (status !== 'draft') onChangedRef.current() }, [status, invitesPending])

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
        <ModalHeader title={title} />
        <ModalBody>
          <StepHeading key="missing">This import is no longer here</StepHeading>
          <p className="text-sm text-slate-600">It may have been finished or thrown away somewhere else. Choose the file again to start over.</p>
        </ModalBody>
        <ModalFooter><Button onClick={onAnother}>Choose a file</Button></ModalFooter>
      </>
    )
  }

  if (status !== 'draft') {
    const made = listCounts(batch)?.[kind] ?? 0
    const linked = batch.summary?.linkedParents ?? 0
    const gone = status === 'undone'
    return (
      <>
        <ModalHeader title={title} />
        <ModalBody>
          <div className="flex items-center gap-2.5">
            {gone ? <ArrowUturnLeftIcon className="h-6 w-6 shrink-0 text-slate-500" aria-hidden="true" /> : <CheckCircleIcon className="h-7 w-7 shrink-0 text-emerald-700" aria-hidden="true" />}
            <StepHeading key={status}>{gone ? 'This import was undone' : !made && linked ? `${kindCount(kind, linked)} linked` : `${kindCount(kind, made)} added`}</StepHeading>
          </div>
          {gone ? <UndoneNote undone={batch.undone ?? null} /> : (
            <>
              {linked > 0 && <p className="text-sm text-slate-600">{linkedLine(linked)}</p>}
              <InvitePeople batchId={batch.batchId} pending={invitesPending ?? 0} onInvited={invited} className="rounded-2xl border border-line px-4 py-4" />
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
    const { create, linked = 0, problems: out } = check.counts[kind]
    const coming = create + linked
    const here = alreadyHere(check, kind)
    const blocker = holdsMore(check, kind) ? 'This import was changed in another window. Go back and choose the file again.' : outdated ? null : importBlocker(check, sheets)
    const { notes } = splitProblems(check.problems)
    return (
      <>
        <ModalHeader title={title} />
        <ModalBody>
          <Stepper steps={STEPS} at={2} />
          <div>
            <StepHeading key="review">{create ? newOnes(kind, create) : linked ? `${kindCount(kind, linked)} to link` : `No new ${kind}`}</StepHeading>
            <div className="mt-1 space-y-1 text-sm text-slate-600">
              {coming > 0 && <p>Nothing is added until you press Import.{MAKES_ACCOUNTS.includes(kind) && ' You can send the invites right after.'}</p>}
              {create > 0 && linked > 0 && <p>{number(linked)} more already {linked === 1 ? 'has' : 'have'} an account, and {linked === 1 ? 'gets' : 'get'} linked to their children.</p>}
              {here.sure > 0 && <p>{number(here.sure)} {KEPT_AS[kind]}</p>}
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
              <WorthALook check={check} sheets={sheets} wayBack={wayBack} inStudents={kind === 'students'} />
            </div>
          )}
          <NewAdmins check={check} wayBack={wayBack} />
          {check.newStudents.length > 0 && <NewPeople kind="students" people={check.newStudents} total={check.newStudentsTotal} />}
          {check.newStaff.length > 0 && <NewPeople kind="staff" people={check.newStaff} total={check.newStaffTotal} />}
          {check.newParents.length > 0 && <NewPeople kind="parents" people={check.newParents} total={check.newParentsTotal} />}
          {check.classPlan.length > 0 && <ClassPlan classes={check.classPlan} total={check.classPlanTotal} />}
        </ModalBody>
        <ModalFooter>
          <p id={blockerId} role={error ? 'alert' : busy ? 'status' : undefined} className={`mr-auto min-w-0 break-words text-sm ${error ? 'text-rose-700' : 'text-slate-600'}`}>
            {error ?? (busy === 'apply' ? 'This can take a minute. Keep this open.' : blocker)}
          </p>
          <Button variant="secondary" disabled={busy !== null} onClick={backToFound}>Back</Button>
          {outdated
            ? <Button loading={busy === 'check'} onClick={() => void runCheck()}>Check again</Button>
            : <Button loading={busy === 'apply'} disabled={blocker !== null} aria-describedby={blocker ? blockerId : undefined} onClick={() => void apply()}>{coming ? `Import ${kindCount(kind, coming)}` : 'Import'}</Button>}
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
      <ModalHeader title={title} actions={touched && <SaveStatusPill status={edits.status} onRetry={() => void edits.retry()} />} />
      <ModalBody>
        <Stepper steps={STEPS} at={1} />
        <div>
          <StepHeading key="match">Match your columns</StepHeading>
          <p className="mt-1 text-sm text-slate-600">{matchedLine(sheets, kind)}</p>
          {others && <p className="mt-1 text-sm text-slate-600"><Said>{others}</Said> To bring in everything at once, use <Link href={IMPORT_PATH} className="font-medium text-accent hover:text-accent-strong">Bring in your lists</Link>.</p>}
        </div>
        {!sure && <Trouble>{unsure}</Trouble>}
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
            only={{ kind, asks: sheets.length > 1 }}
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

function Content({ kind, leaveRef, onClose, onChanged }: Pick<StepsProps, 'kind' | 'leaveRef' | 'onClose' | 'onChanged'>) {
  const [read, setRead] = useState<{ batch: ImportBatch; sure: boolean } | null>(null)
  const year = useSelectedYear()
  useEffect(() => { if (!read) leaveRef.current = onClose })
  if (read) return <Steps key={read.batch.batchId} kind={kind} found={read.batch} sure={read.sure} leaveRef={leaveRef} onClose={onClose} onAnother={() => setRead(null)} onChanged={onChanged} />
  return (
    <>
      <ModalHeader title={ONE_KIND[kind].title} subtitle={year && `For the ${year.label} school year`} />
      <ModalBody>
        <Stepper steps={STEPS} at={0} />
        <YearWarning year={year && { id: year.schoolYearId, label: year.label }} otherwise="To use another year, close this and choose it at the top of the menu first." />
        <ListDropZone only={{ kind, onRead: (batch, sure) => setRead({ batch, sure }) }} />
      </ModalBody>
    </>
  )
}

interface Props {
  kind: ImportKind
  isOpen: boolean
  onClose: () => void
  /** Something was added, its people were invited, or an import was undone. */
  onChanged: () => void
}

export default function ImportDialog({ kind, isOpen, onClose, onChanged }: Props) {
  const leaveRef = useRef(onClose)
  return (
    <Modal isOpen={isOpen} onClose={() => leaveRef.current()} closeOnEscape ariaLabel={ONE_KIND[kind].title} style="w-full max-w-3xl" maxHeightClass="max-h-[90vh]">
      <Content kind={kind} leaveRef={leaveRef} onClose={onClose} onChanged={onChanged} />
    </Modal>
  )
}
