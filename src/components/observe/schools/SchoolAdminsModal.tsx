// src/components/observe/schools/SchoolAdminsModal.tsx
// Observe → Schools → Admins: a school's administrators, who has joined and
// who is still invited, and inviting one more, sending an invite again or
// withdrawing it. Invites come from the school ("SchoolMule invited you");
// replies reach SchoolMule.
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { EnvelopeIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import Modal from '@/components/shared/modal'
import {
  Button, Field, FieldRow, FormSection, ModalBody, ModalFooter, ModalHeader, inputClass, selectClass,
} from '@/components/shared/modalKit'
import { adminInviteError, adminsToSend, blankAdmin } from '@/lib/observeSchools'
import {
  inviteSchoolAdmin, listSchoolAdmins, resendSchoolAdminInvite, revokeSchoolAdminInvite,
} from '@/services/observeSchoolsService'
import type { AdminInviteInput, Honorific, ObserveSchool, SchoolAdmin } from '@/services/types/observeSchools'
import { useNotificationStore } from '@/store/useNotificationStore'

const HONORIFICS: Honorific[] = ['Mr.', 'Ms.', 'Mrs.', 'Dr.']
const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback)
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' }) : '')

interface Props {
  school: ObserveSchool | null
  onClose: () => void
  /** The list's counts changed. */
  onChanged: () => void
}

export default function SchoolAdminsModal({ school, onClose, onChanged }: Props) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [admins, setAdmins] = useState<SchoolAdmin[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null)
  const [draft, setDraft] = useState<AdminInviteInput>(blankAdmin())
  const [tried, setTried] = useState(false)
  const [inviting, setInviting] = useState(false)

  const code = school?.code ?? null
  // The school on screen now: an answer for one shown earlier is dropped.
  const shown = useRef(code)
  useEffect(() => {
    shown.current = code
  }, [code])
  const load = useCallback(async () => {
    if (!code) return
    try {
      const rows = await listSchoolAdmins(code)
      if (shown.current !== code) return
      setAdmins(rows)
      setLoadError(null)
    } catch (err) {
      if (shown.current === code) setLoadError(errorText(err, "The administrators couldn't be loaded"))
    }
  }, [code])

  useEffect(() => {
    setAdmins(null)
    setDraft(blankAdmin())
    setTried(false)
    setConfirmRevoke(null)
    void load()
  }, [load])

  const problem = adminInviteError(draft)

  const invite = async () => {
    setTried(true)
    if (!code || problem) return
    setInviting(true)
    try {
      const [body] = adminsToSend([draft])
      const res = await inviteSchoolAdmin(code, body)
      showNotification(
        res.inviteSent ? `Invite sent to ${res.admin.email}` : `The account was made, but the email didn't go out. Use Send again.`,
        res.inviteSent ? 'success' : 'error',
      )
      setDraft(blankAdmin())
      setTried(false)
      await load()
      onChanged()
    } catch (err) {
      showNotification(errorText(err, "The invite couldn't be sent"), 'error')
    } finally {
      setInviting(false)
    }
  }

  const resend = async (admin: SchoolAdmin) => {
    if (!code) return
    setBusy(admin.userId)
    try {
      await resendSchoolAdminInvite(code, admin.userId)
      showNotification(`Invite sent again to ${admin.email}`, 'success')
      await load()
    } catch (err) {
      showNotification(errorText(err, "The invite couldn't be sent"), 'error')
    } finally {
      setBusy(null)
    }
  }

  const revoke = async (admin: SchoolAdmin) => {
    if (!code) return
    setBusy(admin.userId)
    try {
      await revokeSchoolAdminInvite(code, admin.userId)
      showNotification(`Invite to ${admin.email} withdrawn`, 'success')
      setConfirmRevoke(null)
      await load()
      onChanged()
    } catch (err) {
      showNotification(errorText(err, "The invite couldn't be withdrawn"), 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal isOpen={school !== null} onClose={onClose} closeOnEscape fullScreenOnMobile ariaLabel="School administrators" style="w-full max-w-2xl" maxHeightClass="max-h-full sm:max-h-[90vh]">
      <ModalHeader title="Administrators" subtitle={school?.name} icon={UserPlusIcon} />
      <ModalBody>
        <FormSection label="At this school">
          {loadError ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <span>{loadError}</span>
              <Button type="button" variant="secondary" onClick={() => void load()}>Try again</Button>
            </div>
          ) : !admins ? (
            <p className="text-sm text-slate-400">Loading…</p>
          ) : admins.length === 0 ? (
            <p className="text-sm text-slate-500">No administrators yet. Invite the principal below.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
              {admins.map((a) => (
                <li key={a.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {[a.honorific, a.firstName, a.lastName].filter(Boolean).join(' ')}
                      {a.isPlatformOwner && <span className="ml-2 text-xs font-normal text-slate-400">(you)</span>}
                    </p>
                    <p className="truncate text-xs text-slate-500">{a.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.status === 'ACTIVE' ? (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">Joined</span>
                    ) : confirmRevoke === a.userId ? (
                      <>
                        <span className="text-xs text-slate-500">Withdraw this invite?</span>
                        <Button type="button" variant="secondary" onClick={() => setConfirmRevoke(null)}>Keep</Button>
                        <Button type="button" variant="danger" loading={busy === a.userId} onClick={() => void revoke(a)}>Withdraw</Button>
                      </>
                    ) : (
                      <>
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
                          Invited{a.inviteExpiresAt ? ` · link until ${day(a.inviteExpiresAt)}` : ''}
                        </span>
                        <Button type="button" variant="secondary" loading={busy === a.userId} onClick={() => void resend(a)}>
                          <EnvelopeIcon className="h-4 w-4" />
                          Send again
                        </Button>
                        <Button type="button" variant="secondary" onClick={() => setConfirmRevoke(a.userId)}>Withdraw</Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </FormSection>

        <FormSection label="Invite an administrator">
          <form
            id="invite-admin"
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              void invite()
            }}
          >
            <FieldRow>
              <Field label="Title" htmlFor="invite-title">
                <select id="invite-title" className={selectClass} value={draft.honorific ?? ''} onChange={(e) => setDraft({ ...draft, honorific: (e.target.value || null) as Honorific | null })}>
                  <option value="">No title</option>
                  {HONORIFICS.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </Field>
              <Field label="Email" htmlFor="invite-email">
                <input id="invite-email" type="email" className={inputClass} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} placeholder="principal@school.ca" autoComplete="off" />
              </Field>
            </FieldRow>
            <FieldRow>
              <Field label="First name" htmlFor="invite-first">
                <input id="invite-first" className={inputClass} value={draft.firstName} onChange={(e) => setDraft({ ...draft, firstName: e.target.value })} autoComplete="off" />
              </Field>
              <Field label="Last name" htmlFor="invite-last">
                <input id="invite-last" className={inputClass} value={draft.lastName} onChange={(e) => setDraft({ ...draft, lastName: e.target.value })} autoComplete="off" />
              </Field>
            </FieldRow>
            {tried && problem && <p role="alert" className="text-xs text-rose-600">{problem}</p>}
          </form>
        </FormSection>
      </ModalBody>
      <ModalFooter>
        <Button type="button" variant="secondary" onClick={onClose}>Done</Button>
        <Button type="submit" form="invite-admin" loading={inviting}>
          <EnvelopeIcon className="h-4 w-4" />
          Send invite
        </Button>
      </ModalFooter>
    </Modal>
  )
}
