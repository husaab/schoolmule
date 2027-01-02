'use client'

// Users → Add people: teachers and staff, or parents, several at once. The
// ways that bring in many come first (the parents on the student files, a
// spreadsheet), then a short form. A parent is added together with their
// children, so nobody has to link them afterwards on another page.

import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { CheckCircleIcon, ExclamationTriangleIcon, PlusIcon } from '@heroicons/react/24/outline'
import ConfirmActionModal from '@/components/finance/ConfirmActionModal'
import ImportDialog from '@/components/listImport/ImportDialog'
import StudentPicker, { type PresetStudent } from '@/components/relation/StudentPicker'
import Modal from '@/components/shared/modal'
import { Button, ModalBody, ModalFooter, ModalHeader } from '@/components/shared/modalKit'
import Segmented from '@/components/shared/Segmented'
import { useAccess } from '@/hooks/useAccess'
import { useAccessRoles } from '@/hooks/useAccessRoles'
import { useListImportOn } from '@/hooks/useListImportOn'
import { inviteRequest, isBlank, keepAsContact, newPerson, onFileLine, problemsOf, sendEach, type PeopleKind, type Person, type PersonDone } from '@/lib/addPeople'
import { getParentsOnFile, inviteSchoolUser } from '@/services/adminUserService'
import { createParentStudent } from '@/services/parentStudentService'
import type { ParentsOnFile as OnFile } from '@/services/types/adminUser'
import ParentsOnFile from './ParentsOnFile'
import PersonFields from './PersonFields'

const KINDS = [
  { id: 'staff', label: 'Teachers and staff' },
  { id: 'parents', label: 'Parents' },
] as const

const SAYS = {
  staff: { about: 'Each person gets an email to set a password.', one: 'Person', another: 'Add another person', byHand: 'Or add them here' },
  parents: { about: 'Each parent gets an email to set a password, and sees only their own children.', one: 'Parent', another: 'Add another parent of these children', byHand: 'Or add a parent here' },
} satisfies Record<PeopleKind, object>

/** One of the ways to bring in many at once. */
function ManyWay({ title, children, button, onPress }: { title: string; children: ReactNode; button: string; onPress: () => void }) {
  return (
    <div className="flex min-w-0 flex-1 basis-64 flex-col items-start gap-3 rounded-2xl border border-line bg-side px-4 py-3.5">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <p className="text-sm text-slate-600">{children}</p>
      </div>
      <Button type="button" variant="secondary" onClick={onPress} className="mt-auto">{button}</Button>
    </div>
  )
}

interface Props {
  isOpen: boolean
  onClose: () => void
  /** Which of the two it opens on. */
  start?: PeopleKind
  /** A parent of these children is wanted. */
  family?: PresetStudent[]
  /** It opens on the spreadsheet import. */
  importFirst?: boolean
  /** Somebody was added, invited or linked. */
  onChanged: () => void
}

interface ContentProps extends Pick<Props, 'start' | 'family' | 'onChanged' | 'onClose'> {
  /** What the dialog's own ways out (the cross, Escape, outside it) do. */
  leaveRef: RefObject<() => void>
  /** Opens the spreadsheet import for this kind, where the school can use it. */
  onImport?: (kind: PeopleKind) => void
}

function Content({ start = 'staff', family: preset = [], onChanged, onImport, onClose, leaveRef }: ContentProps) {
  const { fullAdmin } = useAccess()
  const { roles: accessRoles } = useAccessRoles(fullAdmin)
  const nextId = useRef(2)
  const formId = useId()
  const [kind, setKind] = useState<PeopleKind>(start)
  const [rows, setRows] = useState<Record<PeopleKind, Person[]>>({ staff: [newPerson(0)], parents: [newPerson(1)] })
  const [family, setFamily] = useState<PresetStudent[]>(preset)
  const [tried, setTried] = useState(false)
  const [refused, setRefused] = useState<Record<number, string>>({})
  const [done, setDone] = useState<PersonDone[]>([])
  const [going, setGoing] = useState<{ at: number; of: number } | null>(null)
  const [busy, setBusy] = useState(false)
  // Where they were going when something typed would be lost.
  const [leaving, setLeaving] = useState<{ to: () => void } | null>(null)
  const [onFile, setOnFile] = useState<OnFile | 'failed' | null>(null)
  const [showOnFile, setShowOnFile] = useState(false)
  // The row that was just added takes the keyboard.
  const [fresh, setFresh] = useState<number | null>(null)

  const people = rows[kind]
  const childIds = kind === 'parents' ? family.map((c) => c.studentId) : []
  const typed = people.filter((p) => !isBlank(p))
  const toSend = typed.length ? typed : people.slice(0, 1)
  const problems = new Map(toSend.map((p) => [p.id, problemsOf(p, kind, toSend, childIds.length)]))
  const isDirty = Object.values(rows).flat().some((p) => !isBlank(p))
  const says = SAYS[kind]
  // Everyone is on their way, and nothing is left on the form.
  const finished = done.length > 0 && !isDirty && !going

  // Read again after inviting, a list that is there stays: what was said about the invites is on it.
  const loadOnFile = useCallback(() => getParentsOnFile().then((res) => setOnFile(res.data), () => setOnFile((before) => (before && before !== 'failed' ? before : 'failed'))), [setOnFile])
  const wantsFiles = kind === 'parents' && onFile === null && !preset.length
  useEffect(() => { if (wantsFiles) void loadOnFile() }, [wantsFiles, loadOnFile])

  const leaveTo = (to: () => void) => {
    if (busy || going) return
    if (isDirty) setLeaving({ to })
    else to()
  }
  const leave = () => leaveTo(onClose)
  useEffect(() => { leaveRef.current = leave })

  const change = (id: number, patch: Partial<Person>) => {
    setRows((all) => ({ ...all, [kind]: all[kind].map((p) => (p.id === id ? { ...p, ...patch } : p)) }))
    setRefused((all) => Object.fromEntries(Object.entries(all).filter(([other]) => Number(other) !== id)))
  }
  const add = () => {
    const id = nextId.current++
    setFresh(id)
    setRows((all) => ({ ...all, [kind]: [...all[kind], newPerson(id)] }))
  }
  const remove = (id: number) => setRows((all) => ({ ...all, [kind]: all[kind].filter((p) => p.id !== id) }))

  const invite = async (person: Person) => {
    if (!person.email.trim()) return keepAsContact(person, family, createParentStudent)
    const { data } = await inviteSchoolUser(inviteRequest(person, kind, childIds, fullAdmin))
    if (data.linkedExisting) return { text: 'Had an account already. Linked to these children now.' }
    return data.inviteSent ? { text: `Invite sent to ${data.email}` } : { text: 'Account made, but the email didn’t go out. Open them in Users and press Resend invite.', warn: true }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (going) return
    setTried(true)
    if ([...problems.values()].some((p) => Object.keys(p).length)) {
      // The fields are drawn with their problems first.
      requestAnimationFrame(() => document.getElementById(formId)?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setRefused({})
    setGoing({ at: 1, of: toSend.length })
    let went = 0
    const failed = await sendEach(toSend, invite, (so) => {
      went += 1
      setDone((before) => [...before, so])
      setGoing({ at: Math.min(went + 1, toSend.length), of: toSend.length })
    })
    const left = toSend.filter((p) => failed.some((f) => f.id === p.id))
    setRows((all) => ({ ...all, [kind]: left.length ? left : [newPerson(nextId.current++)] }))
    setRefused(Object.fromEntries(failed.map((f) => [f.id, f.message])))
    setTried(false)
    setGoing(null)
    // The next parent is another family's, unless this was opened for one child.
    if (kind === 'parents' && !left.length) setFamily(preset)
    if (went) onChanged()
  }

  const more = () => {
    setDone([])
    setFresh(people[0]?.id ?? null)
  }

  const confirm = (
    <ConfirmActionModal
      request={leaving ? {
        title: 'Leave without sending?',
        message: 'Who you typed in here hasn’t been added yet.',
        confirmLabel: 'Leave anyway',
        onConfirm: async () => leaving.to(),
      } : null}
      onClose={() => setLeaving(null)}
    />
  )

  if (showOnFile && onFile && onFile !== 'failed') {
    return (
      <>
        <ParentsOnFile onFile={onFile} onBack={() => setShowOnFile(false)} onInvited={async () => { onChanged(); await loadOnFile() }} onBusy={setBusy} onClose={leave} />
        {confirm}
      </>
    )
  }

  const doneList = done.length > 0 && (
    <ul role="status" className="divide-y divide-line rounded-2xl border border-line text-sm">
      {done.map(({ id, name, text, warn }) => (
        <li key={id} className="flex items-start gap-2.5 px-4 py-2.5">
          {warn ? <ExclamationTriangleIcon className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" /> : <CheckCircleIcon className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />}
          <span className="min-w-0 break-words"><bdi className="font-medium text-slate-900">{name}</bdi> <span className="text-slate-600">{text}</span></span>
        </li>
      ))}
    </ul>
  )

  if (finished) {
    return (
      <>
        <ModalHeader title={done.length === 1 ? 'Added' : `${done.length} people added`} />
        <ModalBody>{doneList}</ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={more}>Add more</Button>
          <Button type="button" autoFocus onClick={onClose}>Done</Button>
        </ModalFooter>
      </>
    )
  }

  const line = onFile && onFile !== 'failed' ? onFileLine(onFile.parents) : null
  // Opened for one child, the ways that bring in everybody would only be in the way.
  const forOneChild = kind === 'parents' && preset.length > 0
  const hasFiles = kind === 'parents' && line !== null && !forOneChild
  const hasImport = onImport && !forOneChild
  // Somebody without an email is kept as a contact: a parent's only, and only once something is typed.
  const contacts = kind === 'parents' ? typed.filter((p) => !p.email.trim()).length : 0
  const press = contacts === toSend.length ? (contacts === 1 ? 'Add contact' : `Add ${contacts} contacts`)
    : toSend.length === 1 ? 'Send invite'
      : contacts ? `Add ${toSend.length} people` : `Send ${toSend.length} invites`

  return (
    <form id={formId} onSubmit={(e) => void submit(e)} noValidate>
      <ModalHeader title="Add people" subtitle={says.about} />
      <ModalBody>
        <fieldset disabled={going !== null} className="space-y-5">
          <Segmented label="Who to add" options={KINDS} value={kind} onChange={(next) => { setKind(next); setTried(false) }} className="w-full sm:w-auto" />
          {doneList}
          {(hasFiles || hasImport) && (
            <div className="flex flex-wrap gap-3">
              {hasFiles && <ManyWay title="From your student files" button="Look them over and invite" onPress={() => setShowOnFile(true)}>{line}</ManyWay>}
              {hasImport && (
                <ManyWay title="From a spreadsheet" button="Import a spreadsheet" onPress={() => leaveTo(() => onImport(kind))}>
                  {kind === 'staff' ? 'Your staff list in Excel or CSV. We match the columns for you.' : 'A list of parents and their children in Excel or CSV. We match the columns for you.'}
                </ManyWay>
              )}
            </div>
          )}
          {kind === 'parents' && onFile === 'failed' && !forOneChild && (
            <p className="text-sm text-slate-600">
              We couldn’t look for parents on your student files. <button type="button" onClick={() => setOnFile(null)} className="cursor-pointer font-medium text-accent hover:text-accent-strong">Try again</button>
            </p>
          )}
          {(hasFiles || hasImport) && <h3 className="font-display text-lg font-semibold text-slate-900">{says.byHand}</h3>}

          {kind === 'parents' && (
            <div>
              <StudentPicker label="Their children" selected={family} onChange={setFamily} />
              {!family.length && <p className="mt-1 text-xs text-slate-500">A parent without a child here can sign in, and sees nothing until one is linked.</p>}
            </div>
          )}
          {people.map((person, i) => (
            <PersonFields
              key={person.id}
              kind={kind}
              person={person}
              problems={tried ? problems.get(person.id) ?? {} : {}}
              refused={refused[person.id]}
              hasChildren={childIds.length > 0}
              fullAdmin={fullAdmin}
              accessRoles={accessRoles}
              title={people.length > 1 ? `${says.one} ${i + 1}` : null}
              takesFocus={person.id === fresh}
              onChange={(patch) => change(person.id, patch)}
              onRemove={() => remove(person.id)}
            />
          ))}
          <button
            type="button"
            onClick={add}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 p-2.5 text-sm font-medium text-slate-600 transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed"
          >
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            {says.another}
          </button>
        </fieldset>
      </ModalBody>
      <ModalFooter>
        {going && going.of > 1 && <p role="status" className="mr-auto text-sm text-slate-600">{going.at} of {going.of}. Keep this open.</p>}
        <Button type="button" variant="secondary" disabled={going !== null} onClick={leave}>{done.length ? 'Close' : 'Cancel'}</Button>
        <Button type="submit" loading={going !== null}>{going ? 'Sending…' : press}</Button>
      </ModalFooter>
      {confirm}
    </form>
  )
}

/** Mount it fresh each time it opens. */
export default function AddPeopleModal({ isOpen, onClose, onChanged, start = 'staff', importFirst = false, family }: Props) {
  const offersImport = useListImportOn()
  const [importing, setImporting] = useState<PeopleKind | null>(importFirst ? start : null)
  const leaveRef = useRef(onClose)
  if (importing && offersImport) return <ImportDialog kind={importing} isOpen={isOpen} onClose={onClose} onChanged={onChanged} />
  return (
    <Modal isOpen={isOpen} onClose={() => leaveRef.current()} closeOnEscape ariaLabel="Add people" style="w-full max-w-2xl" maxHeightClass="max-h-[90vh]">
      <Content start={start} family={family} onChanged={onChanged} onClose={onClose} leaveRef={leaveRef} onImport={offersImport ? setImporting : undefined} />
    </Modal>
  )
}
