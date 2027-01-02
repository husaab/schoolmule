'use client'

// A school's choices for notes and incidents: who may share with families,
// whether the office is emailed about a new incident, and the kinds of
// incident. A kind that was used can't be deleted, only retired.

import { useState } from 'react'
import { ArchiveBoxIcon, ArrowDownIcon, ArrowUpIcon, ArrowUturnLeftIcon, PencilSquareIcon, TrashIcon } from '@heroicons/react/24/outline'
import { Switch } from '@/components/bells/parts'
import Modal from '@/components/shared/modal'
import { Button, FormSection, ModalBody, ModalFooter, ModalHeader, inputClass } from '@/components/shared/modalKit'
import { SHARING } from '@/lib/studentNotes'
import { addIncidentType, deleteIncidentType, orderIncidentTypes, saveNotesSettings, updateIncidentType } from '@/services/studentNotesService'
import type { FamilySharing, IncidentType, NotesSetup } from '@/services/types/studentNotes'
import { useNotificationStore } from '@/store/useNotificationStore'

const icon =
  'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-fill hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-30 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:h-9 lg:w-9'

interface NotesSettingsModalProps {
  open: boolean
  setup: NotesSetup
  onClose: () => void
  /** Everything here saves by itself: the page reads its setup again. */
  onChanged: () => void
}

function Settings({ setup, onClose, onChanged }: NotesSettingsModalProps) {
  const notify = useNotificationStore((s) => s.showNotification)
  const [sharing, setSharing] = useState(setup.familySharing)
  const [tellOffice, setTellOffice] = useState(setup.tellOffice)
  const [types, setTypes] = useState(setup.types)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState('')
  const [renaming, setRenaming] = useState<{ typeId: string; label: string } | null>(null)

  const run = async (work: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    try {
      await work()
      onChanged()
      return true
    } catch (e) {
      notify(e instanceof Error ? e.message : 'That didn’t work. Please try again.', 'error')
      return false
    } finally {
      setBusy(false)
    }
  }
  // Shown at once, and put back when it couldn't be saved.
  const save = async (patch: { familySharing?: FamilySharing; tellOffice?: boolean }) => {
    setSharing(patch.familySharing ?? sharing)
    setTellOffice(patch.tellOffice ?? tellOffice)
    const ok = await run(async () => void (await saveNotesSettings(patch)))
    if (ok) return notify('Saved.', 'success')
    setSharing(sharing)
    setTellOffice(tellOffice)
  }
  const list = (work: () => Promise<IncidentType[]>) => run(async () => setTypes(await work()))

  const active = types.filter((t) => !t.retired)
  const retired = types.filter((t) => t.retired)
  const move = (i: number, by: -1 | 1) => {
    const next = [...active]
    next.splice(i + by, 0, ...next.splice(i, 1))
    void list(() => orderIncidentTypes([...next, ...retired].map((t) => t.typeId)))
  }

  const row = (t: IncidentType, i: number) => (
    <li key={t.typeId} className="flex flex-wrap items-center gap-x-2 border-b border-line py-1.5 text-sm">
      {renaming?.typeId === t.typeId ? (
        <form
          className="flex min-w-0 flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void list(() => updateIncidentType(t.typeId, { label: renaming.label })).then((ok) => ok && setRenaming(null))
          }}
        >
          <input autoFocus aria-label={`New name for ${t.label}`} maxLength={60} value={renaming.label} onChange={(e) => setRenaming({ ...renaming, label: e.target.value })} className={inputClass} />
          <Button type="submit" loading={busy} disabled={!renaming.label.trim()}>Save</Button>
          <Button type="button" variant="secondary" onClick={() => setRenaming(null)}>Cancel</Button>
        </form>
      ) : (
        <>
          <span className={`min-w-0 flex-1 break-words ${t.retired ? 'text-slate-500' : 'font-medium text-slate-900'}`}>{t.label}{t.retired && ' (retired)'}</span>
          <span className="flex">
            {!t.retired && (
              <>
                <button type="button" aria-label={`Move ${t.label} up`} disabled={busy || i === 0} onClick={() => move(i, -1)} className={icon}><ArrowUpIcon className="h-4 w-4" aria-hidden /></button>
                <button type="button" aria-label={`Move ${t.label} down`} disabled={busy || i === active.length - 1} onClick={() => move(i, 1)} className={icon}><ArrowDownIcon className="h-4 w-4" aria-hidden /></button>
              </>
            )}
            <button type="button" title="Rename" aria-label={`Rename ${t.label}`} disabled={busy} onClick={() => setRenaming({ typeId: t.typeId, label: t.label })} className={icon}><PencilSquareIcon className="h-4 w-4" aria-hidden /></button>
            {t.retired ? (
              <button type="button" title="Bring back" aria-label={`Bring back ${t.label}`} disabled={busy} onClick={() => void list(() => updateIncidentType(t.typeId, { retired: false }))} className={icon}><ArrowUturnLeftIcon className="h-4 w-4" aria-hidden /></button>
            ) : t.inUse ? (
              <button type="button" title="Retire: an incident uses it" aria-label={`Retire ${t.label}`} disabled={busy} onClick={() => void list(() => updateIncidentType(t.typeId, { retired: true }))} className={icon}><ArchiveBoxIcon className="h-4 w-4" aria-hidden /></button>
            ) : (
              <button type="button" title="Delete" aria-label={`Delete ${t.label}`} disabled={busy} onClick={() => void list(() => deleteIncidentType(t.typeId))} className={icon}><TrashIcon className="h-4 w-4" aria-hidden /></button>
            )}
          </span>
        </>
      )}
    </li>
  )

  return (
    <>
      <ModalHeader title="Notes and incidents settings" />
      <ModalBody>
        <FormSection label="Who may share with families">
          <div role="radiogroup" aria-label="Who may share with families" className="border-t border-line">
            {SHARING.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-start gap-3 border-b border-line py-2.5 text-sm">
                <input type="radio" name="family-sharing" checked={sharing === s.id} disabled={busy} onChange={() => void save({ familySharing: s.id })} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-accent" />
                <span><span className="block font-medium text-slate-900">{s.label}</span><span className="block text-slate-600">{s.hint}</span></span>
              </label>
            ))}
          </div>
          <p className="text-sm text-slate-600">A family only ever reads the words somebody wrote for them, about their own child.</p>
        </FormSection>
        <div className="flex items-start gap-4">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block font-medium text-slate-900">Email the office about a new incident</span>
            <span className="block text-slate-600">To everyone with the Notes and incidents permission. It says what kind and which day, never who or what.</span>
          </span>
          <Switch on={tellOffice} label="Email the office about a new incident" disabled={busy} onChange={(on) => void save({ tellOffice: on })} />
        </div>
        <FormSection label="Kinds of incident">
          <ul className="border-t border-line">{active.map(row)}{retired.map(row)}</ul>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              void list(() => addIncidentType(adding)).then((ok) => ok && setAdding(''))
            }}
          >
            <input aria-label="A new kind of incident" placeholder="Add a kind…" maxLength={60} value={adding} onChange={(e) => setAdding(e.target.value)} className={inputClass} />
            <Button type="submit" variant="secondary" disabled={busy || !adding.trim()}>Add</Button>
          </form>
        </FormSection>
      </ModalBody>
      <ModalFooter><Button type="button" onClick={onClose}>Done</Button></ModalFooter>
    </>
  )
}

export default function NotesSettingsModal(props: NotesSettingsModalProps) {
  return (
    <Modal isOpen={props.open} onClose={props.onClose} size="lg" closeOnEscape ariaLabel="Notes and incidents settings">
      {props.open && <Settings {...props} />}
    </Modal>
  )
}
