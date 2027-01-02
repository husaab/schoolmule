'use client'
// Help and contact's form: what it is about, the message, and where to reply
// (their account's address unless they change it). Their name and school come
// from the session on the server, so nobody types who they are.
import { useState, type FormEvent } from 'react'
import { CheckCircleIcon } from '@heroicons/react/24/outline'
import PageSection from '@/components/shell/PageSection'
import { Button, Field, inputClass, textareaClass } from '@/components/shared/modalKit'
import { sendSupportTicket } from '@/services/emailService'
import { useUserStore } from '@/store/useUserStore'
import { SUPPORT_EMAIL, SUPPORT_EMAIL_HREF, SUPPORT_TOPICS } from '@/lib/supportContact'

const NOT_SENT = 'Your message wasn’t sent.'

export default function SupportForm() {
  const accountEmail = useUserStore((s) => s.user.email)
  const [topic, setTopic] = useState(SUPPORT_TOPICS[0])
  const [message, setMessage] = useState('')
  const [typedEmail, setTypedEmail] = useState<string | null>(null)
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')
  const email = typedEmail ?? accountEmail ?? ''

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!message.trim()) return setError('Write a message first.')
    setStatus('sending')
    setError('')
    try {
      const res = await sendSupportTicket({ issueType: topic.value, description: message.trim(), contactEmail: email.trim() })
      if (!res.success) throw new Error(res.message)
      setStatus('sent')
      setMessage('')
    } catch (err) {
      setError((err instanceof Error && err.message) || NOT_SENT)
      setStatus('idle')
    }
  }

  if (status === 'sent') {
    return (
      <PageSection title="Send a message">
        <div role="status" className="flex items-start gap-3 py-3">
          <CheckCircleIcon className="h-6 w-6 shrink-0 text-emerald-600" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-medium text-slate-900">Message sent</p>
            <p className="break-words text-sm text-slate-500">We’ll reply to {email.trim()}.</p>
          </div>
        </div>
        <Button variant="secondary" onClick={() => setStatus('idle')}>Send another</Button>
      </PageSection>
    )
  }

  return (
    <PageSection title="Send a message">
      <form onSubmit={submit} className="space-y-5 pt-2">
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">What is it about?</legend>
          <div className="flex flex-wrap gap-2">
            {SUPPORT_TOPICS.map((t) => (
              <label
                key={t.value}
                className="inline-flex h-10 cursor-pointer items-center rounded-full border border-line bg-white px-4 text-sm text-slate-700 transition-colors hover:bg-side has-checked:border-accent has-checked:bg-accent-soft has-checked:font-medium has-checked:text-accent-strong has-focus-visible:ring-2 has-focus-visible:ring-accent has-focus-visible:ring-offset-2 lg:h-9"
              >
                <input type="radio" name="topic" value={t.value} checked={topic.value === t.value} onChange={() => setTopic(t)} className="sr-only" />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>

        <Field label="Message" htmlFor="support-message">
          <textarea id="support-message" rows={6} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder={topic.prompt} className={textareaClass} />
        </Field>

        <Field label="Reply to" htmlFor="support-email" hint="Your name and school are sent with your message.">
          <input id="support-email" type="email" autoComplete="email" required value={email} onChange={(e) => setTypedEmail(e.target.value)} className={inputClass} />
        </Field>

        {error && (
          <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {error} You can also email <a href={SUPPORT_EMAIL_HREF} className="font-medium underline underline-offset-2">{SUPPORT_EMAIL}</a>.
          </p>
        )}

        <Button type="submit" loading={status === 'sending'} className="w-full sm:w-auto">Send message</Button>
      </form>
    </PageSection>
  )
}
