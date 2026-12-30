'use client'

// The school's statement settings: the contact email every statement and
// email names, the default subject and message (five placeholders, with a
// live preview), and an optional note at the foot of the PDF. Each field can
// go back to its default; Reset to defaults puts them all back.

import React, { useMemo, useState } from 'react'
import Modal from '@/components/shared/modal'
import { Button, Field, ModalBody, ModalFooter, ModalHeader, inputClass, textareaClass } from '@/components/shared/modalKit'
import { useNotificationStore } from '@/store/useNotificationStore'
import { resetStatementSettings, saveStatementSettings } from '@/services/tuitionStatementsService'
import type { StatementSettings } from '@/services/types/tuitionStatements'
import { PLACEHOLDERS, fillTemplate, sampleBalanceSentence, templateProblem } from '@/lib/tuitionStatements'
import { errorMessage } from '../format'
import { linkButton } from './statementsUi'

interface StatementSettingsModalProps {
  open: boolean
  settings: StatementSettings
  schoolName: string
  periodLabel: string
  onClose: () => void
  onSaved: (next: StatementSettings) => void
}

export default function StatementSettingsModal(props: StatementSettingsModalProps) {
  return (
    <Modal isOpen={props.open} onClose={props.onClose} size="2xl" fullScreenOnMobile>
      {props.open && <SettingsForm {...props} />}
    </Modal>
  )
}

function SettingsForm({ settings, schoolName, periodLabel, onClose, onSaved }: StatementSettingsModalProps) {
  const showNotification = useNotificationStore((s) => s.showNotification)
  const [contactEmail, setContactEmail] = useState(settings.contactEmail ?? '')
  const [subject, setSubject] = useState(settings.subject)
  const [body, setBody] = useState(settings.body)
  const [footerNote, setFooterNote] = useState(settings.footerNote)
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const problem = templateProblem({ subject, body })
  const emailProblem = contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim()) ? 'Enter a valid email address' : null
  const preview = useMemo(() => {
    const values = {
      parent: 'Karim Saleh',
      period: periodLabel,
      balanceSentence: sampleBalanceSentence(new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })),
      contactEmail: contactEmail.trim() || settings.defaults.contactEmail || '',
      school: schoolName,
    }
    return { subject: fillTemplate(subject, values), body: fillTemplate(body, values) }
  }, [subject, body, contactEmail, periodLabel, schoolName, settings.defaults.contactEmail])

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      const res = await saveStatementSettings({ contactEmail: contactEmail.trim() || null, subject, body, footerNote })
      onSaved(res.data)
      showNotification('Statement settings saved', 'success')
      onClose()
    } catch (err) {
      setError(errorMessage(err, 'Could not save the settings'))
    } finally {
      setSaving(false)
    }
  }

  const reset = async () => {
    setResetting(true)
    setError(null)
    try {
      const res = await resetStatementSettings()
      onSaved(res.data)
      setContactEmail(res.data.contactEmail ?? '')
      setSubject(res.data.subject)
      setBody(res.data.body)
      setFooterNote(res.data.footerNote)
      showNotification('Statement settings are back to the defaults', 'success')
    } catch (err) {
      setError(errorMessage(err, 'Could not reset the settings'))
    } finally {
      setResetting(false)
    }
  }

  const restoreDefault = (field: 'contactEmail' | 'subject' | 'body' | 'footerNote') => {
    const d = settings.defaults
    if (field === 'contactEmail') setContactEmail(d.contactEmail ?? '')
    if (field === 'subject') setSubject(d.subject)
    if (field === 'body') setBody(d.body)
    if (field === 'footerNote') setFooterNote(d.footerNote)
  }
  const defaultLink = (field: 'contactEmail' | 'subject' | 'body' | 'footerNote', same: boolean) =>
    same ? null : <button type="button" className={`${linkButton} text-xs`} onClick={() => restoreDefault(field)}>Use default</button>

  return (
    <>
      <ModalHeader title="Statement settings" subtitle="Used by every tuition statement this school sends" />
      <ModalBody>
        <Field label="Contact email" htmlFor="st-contact" hint={`On every statement and email, and where replies go. Default: the school's email${settings.defaults.contactEmail ? ` (${settings.defaults.contactEmail})` : ''}.`}>
          <input id="st-contact" type="email" className={inputClass} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder={settings.defaults.contactEmail ?? 'office@yourschool.ca'} />
          <div className="mt-1 flex justify-end">{defaultLink('contactEmail', (contactEmail.trim() || null) === (settings.defaults.contactEmail ?? null))}</div>
          {emailProblem && <p className="mt-1 text-sm text-rose-600">{emailProblem}</p>}
        </Field>

        <Field label="Subject" htmlFor="st-subject">
          <input id="st-subject" className={inputClass} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
          <div className="mt-1 flex justify-end">{defaultLink('subject', subject === settings.defaults.subject)}</div>
        </Field>

        <Field label="Message" htmlFor="st-body" hint={`You can use ${PLACEHOLDERS.join(', ')}.`}>
          <textarea id="st-body" rows={9} className={textareaClass} value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} />
          <div className="mt-1 flex justify-end">{defaultLink('body', body === settings.defaults.body)}</div>
        </Field>

        {problem && <p className="text-sm text-rose-600">{problem}</p>}

        <section aria-label="Preview" className="rounded-xl border border-line bg-slate-50 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">Preview</h3>
          <p className="mt-2 text-sm font-medium text-slate-900">{preview.subject}</p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{preview.body}</p>
          <p className="mt-2 text-xs text-slate-500">Each family sees its own name, period and balance.</p>
        </section>

        <Field label="Note at the foot of the PDF" htmlFor="st-note" hint="Optional, for example how to pay. Leave empty for none.">
          <textarea id="st-note" rows={2} className={textareaClass} value={footerNote} onChange={(e) => setFooterNote(e.target.value)} maxLength={500} />
          <div className="mt-1 flex justify-end">{defaultLink('footerNote', footerNote === settings.defaults.footerNote)}</div>
        </Field>

        {error && <p role="alert" className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={reset} loading={resetting} className="mr-auto">Reset to defaults</Button>
        <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button onClick={save} loading={saving} disabled={Boolean(problem || emailProblem)}>Save</Button>
      </ModalFooter>
    </>
  )
}
