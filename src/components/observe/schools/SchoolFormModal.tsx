// src/components/observe/schools/SchoolFormModal.tsx
// Observe → Schools: the New school dialog (name, logo, place on /signup and
// the administrators to invite) and the Edit dialog (name, logo, shown on
// /signup or not). A new school gets the current school year and its two
// terms (Sep 2 → Jan 31, Feb 1 → Jun 30) on the server.
'use client'

import { useMemo, useState } from 'react'
import { BuildingLibraryIcon, PlusIcon, XMarkIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import {
  Button, Field, FieldRow, FormSection, ModalBody, ModalFooter, ModalHeader, inputClass, selectClass,
} from '@/components/shared/modalKit'
import LogoPicker, { type LogoChoice } from '@/components/branding/LogoPicker'
import {
  adminInviteError, adminsToSend, blankAdmin, cleanSchoolName, codeFromName, isBlankAdmin, schoolNameError,
} from '@/lib/observeSchools'
import { getSchoolSlug } from '@/lib/schoolUtils'
import {
  createSchool, removeSchoolLogo, updateSchool, uploadSchoolLogo,
} from '@/services/observeSchoolsService'
import type { AdminInviteInput, Honorific, ObserveSchool } from '@/services/types/observeSchools'
import { useNotificationStore } from '@/store/useNotificationStore'

const HONORIFICS: Honorific[] = ['Mr.', 'Ms.', 'Mrs.', 'Dr.']

interface Props {
  isOpen: boolean
  /** null: a new school. */
  school: ObserveSchool | null
  /** Every school, for "place on the signup page after …". */
  schools: ObserveSchool[]
  onClose: () => void
  onSaved: () => void
}

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)

export default function SchoolFormModal({ isOpen, school, schools, onClose, onSaved }: Props) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const editing = school !== null
  const listed = useMemo(() => schools.filter((s) => s.showOnSignup && s.position !== null).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)), [schools])

  const [name, setName] = useState('')
  const [showOnSignup, setShowOnSignup] = useState(true)
  /** Place on /signup; null = last, whatever the list holds by then. */
  const [position, setPosition] = useState<number | null>(null)
  const [logo, setLogo] = useState<LogoChoice>({ kind: 'keep' })
  const [admins, setAdmins] = useState<AdminInviteInput[]>([blankAdmin()])
  const [saving, setSaving] = useState(false)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // A fresh form each time it opens, or opens for another school; a reload of
  // the list behind it (a new object, one more school) keeps what was typed.
  const opening = isOpen ? school?.code ?? 'new' : null
  const [openedFor, setOpenedFor] = useState<string | null>(null)
  if (opening !== openedFor) {
    setOpenedFor(opening)
    if (opening !== null) {
      setName(school?.name ?? '')
      setShowOnSignup(school?.showOnSignup ?? true)
      setPosition(null)
      setLogo({ kind: 'keep' })
      setAdmins([blankAdmin()])
      setTried(false)
      setError(null)
    }
  }
  const place = position ?? listed.length + 1

  const nameProblem = schoolNameError(name)
  const code = editing ? school.code : codeFromName(cleanSchoolName(name))
  const adminProblems = admins.map((a) => (isBlankAdmin(a) ? null : adminInviteError(a)))

  const setAdmin = (i: number, patch: Partial<AdminInviteInput>) =>
    setAdmins((rows) => rows.map((row, j) => (j === i ? { ...row, ...patch } : row)))

  const saveLogo = async (schoolCode: string): Promise<string | null> => {
    try {
      if (logo.kind === 'new') await uploadSchoolLogo(schoolCode, logo.file, logo.file.name)
      if (logo.kind === 'remove') await removeSchoolLogo(schoolCode)
      return null
    } catch (err) {
      return errorText(err, "The logo couldn't be saved")
    }
  }

  const submit = async () => {
    setTried(true)
    if (nameProblem || adminProblems.some(Boolean)) return
    setSaving(true)
    setError(null)
    try {
      if (editing) {
        const patch: { name?: string; showOnSignup?: boolean } = {}
        if (cleanSchoolName(name) !== school.name) patch.name = cleanSchoolName(name)
        if (showOnSignup !== school.showOnSignup) patch.showOnSignup = showOnSignup
        if (Object.keys(patch).length) await updateSchool(school.code, patch)
        const logoError = await saveLogo(school.code)
        if (logoError) showNotification(logoError, 'error')
        else showNotification(`${cleanSchoolName(name)} saved`, 'success')
      } else {
        const result = await createSchool({
          name: cleanSchoolName(name),
          showOnSignup,
          position: showOnSignup ? place : null,
          admins: adminsToSend(admins),
        })
        const logoError = await saveLogo(result.school.code)
        const sent = result.invites.filter((i) => i.inviteSent).length
        const failed = result.invites.filter((i) => !i.inviteSent)
        if (logoError) showNotification(`${result.school.name} was created, but ${logoError.toLowerCase()}. Edit the school to try again.`, 'error')
        else if (failed.length) showNotification(`${result.school.name} was created. ${failed.length} invite${failed.length === 1 ? '' : 's'} didn't go out: open Admins to send ${failed.length === 1 ? 'it' : 'them'} again.`, 'error')
        else showNotification(`${result.school.name} created${sent ? `. ${sent} invite${sent === 1 ? '' : 's'} sent.` : ''}`, 'success')
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(errorText(err, editing ? "The school couldn't be saved" : "The school couldn't be created"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} closeOnEscape fullScreenOnMobile ariaLabel={editing ? 'Edit school' : 'New school'} style="w-full max-w-2xl" maxHeightClass="max-h-full sm:max-h-[90vh]">
      <ModalHeader
        title={editing ? `Edit ${school.name}` : 'New school'}
        subtitle={editing ? `Code ${school.code}` : 'The school, its logo, its place on the signup page and its administrators'}
        icon={BuildingLibraryIcon}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <ModalBody>
          <FormSection label="School">
            <Field label="Name" htmlFor="school-name" required hint={!editing && code ? `Code ${code} · signup link /signup/${getSchoolSlug(code)}` : undefined}>
              <input
                id="school-name"
                className={inputClass}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Greenhill Islamic School"
                autoFocus
                maxLength={120}
              />
            </Field>
            {tried && nameProblem && <p role="alert" className="-mt-2 text-xs text-rose-600">{nameProblem}</p>}
            <Field label="Logo">
              <LogoPicker code={editing ? school.code : null} name={cleanSchoolName(name)} currentUrl={school?.logoUrl ?? null} choice={logo} onChange={setLogo} />
            </Field>
          </FormSection>

          <FormSection label="Signup page">
            <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
              <input type="checkbox" className="mt-0.5 h-4 w-4 cursor-pointer accent-cyan-600" checked={showOnSignup} onChange={(e) => setShowOnSignup(e.target.checked)} />
              <span>
                Show on the signup page
                <span className="block text-xs text-slate-400">Families and staff pick their school there. A hidden school can&apos;t be signed up for; its administrators still invite people.</span>
              </span>
            </label>
            {!editing && showOnSignup && (
              <Field label="Place" htmlFor="school-position">
                <select id="school-position" className={selectClass} value={place} onChange={(e) => setPosition(Number(e.target.value))}>
                  <option value={1}>First</option>
                  {listed.map((s, i) => (
                    <option key={s.code} value={i + 2}>After {s.name}</option>
                  ))}
                </select>
              </Field>
            )}
          </FormSection>

          {!editing && (
            <FormSection label="Administrators">
              <p className="-mt-1 text-xs text-slate-400">
                Add as many as the school needs. Each gets an email from the school inviting them to set up their account, and can invite teachers and other administrators. You can also invite more later from Admins.
              </p>
              {admins.map((a, i) => (
                <div key={i} className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">Administrator {admins.length > 1 ? i + 1 : ''}</span>
                    <button
                      type="button"
                      onClick={() => setAdmins((rows) => (rows.length === 1 ? [blankAdmin()] : rows.filter((_, j) => j !== i)))}
                      aria-label={`Remove administrator ${i + 1}`}
                      className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  </div>
                  <FieldRow>
                    <Field label="Title" htmlFor={`admin-${i}-title`}>
                      <select id={`admin-${i}-title`} className={selectClass} value={a.honorific ?? ''} onChange={(e) => setAdmin(i, { honorific: (e.target.value || null) as Honorific | null })}>
                        <option value="">No title</option>
                        {HONORIFICS.map((h) => <option key={h} value={h}>{h}</option>)}
                      </select>
                    </Field>
                    <Field label="Email" htmlFor={`admin-${i}-email`}>
                      <input id={`admin-${i}-email`} type="email" className={inputClass} value={a.email} onChange={(e) => setAdmin(i, { email: e.target.value })} placeholder="principal@school.ca" autoComplete="off" />
                    </Field>
                  </FieldRow>
                  <FieldRow>
                    <Field label="First name" htmlFor={`admin-${i}-first`}>
                      <input id={`admin-${i}-first`} className={inputClass} value={a.firstName} onChange={(e) => setAdmin(i, { firstName: e.target.value })} autoComplete="off" />
                    </Field>
                    <Field label="Last name" htmlFor={`admin-${i}-last`}>
                      <input id={`admin-${i}-last`} className={inputClass} value={a.lastName} onChange={(e) => setAdmin(i, { lastName: e.target.value })} autoComplete="off" />
                    </Field>
                  </FieldRow>
                  {tried && adminProblems[i] && <p role="alert" className="text-xs text-rose-600">{adminProblems[i]}</p>}
                </div>
              ))}
              {admins.length < 10 && (
                <Button type="button" variant="secondary" onClick={() => setAdmins((rows) => [...rows, blankAdmin()])}>
                  <PlusIcon className="h-4 w-4" />
                  Another administrator
                </Button>
              )}
            </FormSection>
          )}

          {error && <p role="alert" className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        </ModalBody>
        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>{editing ? 'Save' : 'Create school'}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
